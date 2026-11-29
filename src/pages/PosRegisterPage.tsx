import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  History,
  PauseCircle,
  Printer,
  RotateCcw,
  Search,
  Zap,
} from "lucide-react";
import { CartTable } from "../components/pos/CartTable";
import { CashMovementModal } from "../components/pos/CashMovementModal";
import { HeldBillsModal } from "../components/pos/HeldBillsModal";
import { PaymentModal } from "../components/pos/PaymentModal";
import { ShiftCloseModal } from "../components/pos/ShiftCloseModal";
import { ShiftOpenModal } from "../components/pos/ShiftOpenModal";
import { TodaySalesDrawer } from "../components/pos/TodaySalesDrawer";
import { useAuth } from "../context/AuthContext";
import { useTerminal } from "../context/TerminalContext";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner";
import { usePosShortcuts } from "../hooks/usePosShortcuts";
import { ipc, IpcError } from "../services/ipc";
import type {
  AppNavTab,
  CartItem,
  CashierShift,
  CreateSaleRequest,
  HeldBill,
  PrintOutcome,
  Product,
  SaleWithItems,
} from "../types/domain";
import {
  addProductToCart,
  calculateCartTotals,
  formatRupiah,
  updateCartItemQuantity,
} from "../utils/posCalculator";
import { playErrorBeep, playScanSuccessBeep } from "../utils/sound";
import { APP_VERSION_LABEL } from "../version";

interface PosRegisterPageProps {
  onNavigateTab?: (tab: AppNavTab) => void;
  suppressShiftBarrier?: boolean;
}

interface PendingPayment {
  request: CreateSaleRequest;
  cart: CartItem[];
}

export const PosRegisterPage: React.FC<PosRegisterPageProps> = ({
  onNavigateTab,
  suppressShiftBarrier = false,
}) => {
  const { user, logout } = useAuth();
  const canViewReports = user?.role === "ADMIN" || user?.role === "REPORTER";
  const {
    activeShift,
    loadingShift,
    refreshActiveShift,
    openReceiptPreview,
    previewReceipt,
    previewShiftReport,
    openShiftReportPreview,
    terminalStatus,
  } = useTerminal();

  // Shift modals state
  const [shiftOpenModalOpen, setShiftOpenModalOpen] = useState<boolean>(false);
  const [shiftCloseSnapshot, setShiftCloseSnapshot] =
    useState<CashierShift | null>(null);
  const shiftCloseModalOpen = shiftCloseSnapshot !== null;
  const [cashMovementModalOpen, setCashMovementModalOpen] = useState<boolean>(false);

  const registerKey = `${user?.id}:${terminalStatus?.config.terminal_name}`;
  const paymentStorageKey = `muditamart:pending-payment:${registerKey}`;
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(() => {
    try {
      const saved = localStorage.getItem(paymentStorageKey);
      return saved ? JSON.parse(saved) as PendingPayment : null;
    } catch {
      return null;
    }
  });

  // Cart & selection state
  const [cart, renderCart] = useState<CartItem[]>(pendingPayment?.cart ?? []);
  const currentCart = useRef(cart);
  const setCart = useCallback((update: CartItem[] | ((previous: CartItem[]) => CartItem[])) => {
    const next = typeof update === "function" ? update(currentCart.current) : update;
    currentCart.current = next;
    renderCart(next);
  }, []);
  const scansInProgress = useRef(0);
  const retryPaymentButton = useRef<HTMLButtonElement>(null);
  const [scanning, setScanning] = useState(false);
  const [revisedPayment, setRevisedPayment] = useState<{
    cart: CartItem[];
    total: number;
    previousTotal: number;
    cashReceived: number;
  } | null>(null);
  const priceReview = revisedPayment?.cart === cart ? revisedPayment : null;

  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(
    null
  );

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState<boolean>(false);
  const [dropdownIndex, setDropdownIndex] = useState<number>(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownItemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!searchDropdownOpen || searchResults.length === 0) return;
    dropdownItemRefs.current[dropdownIndex]?.scrollIntoView({
      block: "nearest",
    });
  }, [dropdownIndex, searchDropdownOpen, searchResults.length]);

  // Feedback banners
  const [alertBanner, setAlertBanner] = useState<{
    type: "error" | "warning" | "success";
    message: string;
  } | null>(null);

  // Modals & drawers
  const [paymentModalOpen, setPaymentModalOpen] = useState<boolean>(false);
  const [submittingSale, setSubmittingSale] = useState<boolean>(false);
  const [paymentNeedsReconciliation, setPaymentNeedsReconciliation] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [lastCompletedSaleId, setLastCompletedSaleId] = useState<string | null>(
    null
  );
  const isSubmittingCheckoutRef = useRef<boolean>(false);

  useEffect(() => {
    if (pendingPayment && !submittingSale) retryPaymentButton.current?.focus();
  }, [pendingPayment, submittingSale]);

  const [heldModalMode, setHeldModalMode] = useState<"HOLD" | "RECALL" | null>(
    null
  );
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [loadingHeldBills, setLoadingHeldBills] = useState<boolean>(false);
  const recallStorageKey = `muditamart:pending-recall:${registerKey}`;
  const [pendingRecallId, setPendingRecallId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(recallStorageKey);
    } catch {
      return null;
    }
  });
  const [recallError, setRecallError] = useState<string | null>(null);
  const recallingHeldBill = useRef(false);
  const [recalling, setRecalling] = useState(false);

  const [todaySalesOpen, setTodaySalesOpen] = useState<boolean>(false);
  const [todaySales, setTodaySales] = useState<SaleWithItems[]>([]);
  const [loadingTodaySales, setLoadingTodaySales] = useState<boolean>(false);

  const totals = calculateCartTotals(cart);
  const confirmedTotal = priceReview?.total ?? totals.totalAmount;

  const showBanner = useCallback(
    (type: "error" | "warning" | "success", message: string) => {
      setAlertBanner({ type, message });
    },
    []
  );

  // Auto-clear banners after 5s
  useEffect(() => {
    if (!alertBanner) return;
    const timer = setTimeout(() => {
      setAlertBanner(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [alertBanner]);

  // Flash highlight on newly scanned/updated cart row
  const flashProductHighlight = useCallback((productId: string) => {
    setHighlightedProductId(productId);
    setTimeout(() => {
      setHighlightedProductId((prev) => (prev === productId ? null : prev));
    }, 650);
  }, []);

  // Load Held Bills count on mount
  const refreshHeldBills = useCallback(async () => {
    try {
      const list = await ipc.listHeldBills();
      setHeldBills(list);
    } catch {
      // ignore background count error
    }
  }, []);

  useEffect(() => {
    void refreshHeldBills();
  }, [refreshHeldBills]);

  // Add a product object into the cart with stock validation
  const handleAddProductObject = useCallback(
    (product: Product) => {
      if (isSubmittingCheckoutRef.current || recallingHeldBill.current) return;
      const result = addProductToCart(currentCart.current, product, 1);
      if (result.error) {
        playErrorBeep();
        showBanner("error", result.error);
        return;
      }
      playScanSuccessBeep();
      setCart(result.items);
      const idx = result.items.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        setSelectedIndex(idx);
      }
      flashProductHighlight(product.id);
      setSearchQuery("");
      setSearchResults([]);
      setSearchDropdownOpen(false);
    },
    [setCart, flashProductHighlight, showBanner]
  );

  // Handle Barcode / Exact SKU scan from USB HID Scanner or Enter in search box
  const handleScanCode = useCallback(
    async (rawCode: string, fallback?: Product) => {
      const code = rawCode.trim();
      if (!code || isSubmittingCheckoutRef.current) return;
      scansInProgress.current += 1;
      setScanning(true);
      try {
        const product = await ipc.findProductByCode(code);
        handleAddProductObject(product);
      } catch (err) {
        if (fallback && err instanceof IpcError && err.code === "NotFound") {
          handleAddProductObject(fallback);
          return;
        }
        playErrorBeep();
        showBanner(
          "error",
          err instanceof Error
            ? err.message
            : `Kode barcode / SKU "${code}" tidak ditemukan.`
        );
      } finally {
        scansInProgress.current -= 1;
        if (scansInProgress.current === 0) setScanning(false);
      }
    },
    [handleAddProductObject, showBanner]
  );

  const isAnyModalOpen =
    paymentModalOpen ||
    heldModalMode !== null || pendingRecallId !== null ||
    todaySalesOpen ||
    shiftOpenModalOpen ||
    shiftCloseModalOpen ||
    cashMovementModalOpen ||
    Boolean(previewReceipt) ||
    Boolean(previewShiftReport);

  // Invarian & FR-35: Kasir wajib membuka shift kasir terlebih dahulu
  useEffect(() => {
    if (
      !suppressShiftBarrier &&
      !shiftCloseSnapshot &&
      user?.role === "CASHIER" &&
      activeShift === null
    ) {
      setShiftOpenModalOpen(true);
    }
  }, [user, activeShift, suppressShiftBarrier, shiftCloseSnapshot]);

  // Kembalikan fokus kursor ke input pencarian saat modal pratinjau struk ditutup
  const prevPreviewReceiptRef = useRef<boolean>(false);
  useEffect(() => {
    if (prevPreviewReceiptRef.current && !previewReceipt) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
    prevPreviewReceiptRef.current = Boolean(previewReceipt);
  }, [previewReceipt]);

  const handlePrintXReport = useCallback(async () => {
    if (!activeShift) {
      showBanner("warning", "Belum ada shift kasir aktif.");
      return;
    }
    try {
      const rep = await ipc.getShiftXReport(activeShift.id);
      const outcome = await ipc.printShiftReport(rep);
      if (outcome.show_preview_modal) {
        openShiftReportPreview(rep, outcome);
      } else {
        showBanner("success", "Laporan X (audit sementara) berhasil dicetak.");
      }
    } catch (err) {
      showBanner(
        "error",
        `Gagal mencetak Laporan X: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }, [activeShift, openShiftReportPreview, showBanner]);

  // Global USB HID Barcode Scanner hook
  useBarcodeScanner({
    enabled: !isAnyModalOpen && !pendingPayment && !submittingSale,
    onScan: (barcode) => {
      void handleScanCode(barcode);
    },
  });

  // Live product search when user types in search input
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchDropdownOpen(false);
      return;
    }

    const handle = setTimeout(async () => {
      try {
        const products = await ipc.listProducts({
          search: trimmed,
          only_active: true,
        });
        setSearchResults(products.slice(0, 12));
        setDropdownIndex(0);
        setSearchDropdownOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 120);

    return () => clearTimeout(handle);
  }, [searchQuery]);

  // Execute cash sale checkout
  const executeCheckout = useCallback(
    async (cashReceived: number) => {
      if (isSubmittingCheckoutRef.current || (!pendingPayment && cart.length === 0)) return;
      if (scansInProgress.current > 0 || currentCart.current !== cart) {
        showBanner("warning", "Tunggu semua hasil scan muncul sebelum membayar.");
        return;
      }
      if (!pendingPayment && cashReceived < confirmedTotal) {
        playErrorBeep();
        showBanner("error", "Nominal uang diterima kurang dari total tagihan.");
        return;
      }

      isSubmittingCheckoutRef.current = true;
      setSubmittingSale(true);
      setPaymentError(null);
      let attempted = false;
      try {
        const payment = pendingPayment ?? {
          request: {
            payment_id: crypto.randomUUID(),
            expected_total: confirmedTotal,
            restore_generation: terminalStatus?.restore_generation,
            items: cart.map((item) => ({ product_id: item.product.id, quantity: item.quantity })),
            cash_received: cashReceived,
          },
          cart,
        };
        if (!pendingPayment) {
          localStorage.setItem(paymentStorageKey, JSON.stringify(payment));
          setPendingPayment(payment);
        }
        attempted = true;
        const receipt = await ipc.createSale({
          ...payment.request,
          expected_total: payment.request.expected_total ?? calculateCartTotals(payment.cart).totalAmount,
        });
        localStorage.removeItem(paymentStorageKey);
        setPendingPayment(null);
        setPaymentNeedsReconciliation(false);
        setRevisedPayment(null);

        setLastCompletedSaleId(receipt.sale.id);

        // Tutup PaymentModal & reset keranjang belanja seketika agar tidak ada modal ganda di latar belakang
        setPaymentModalOpen(false);
        setCart([]);
        setSelectedIndex(0);
        setEditingProductId(null);

        if (receipt.sale.status === "VOIDED") {
          showBanner("warning", `Pembayaran ${receipt.sale.receipt_number} sudah dibatalkan.`);
          openReceiptPreview(receipt);
          return;
        }

        playScanSuccessBeep();
        // Trigger local thermal print + cash drawer pulse (if enabled)
        let outcome: PrintOutcome | null = null;
        let printError: string | null = null;
        try {
          outcome = await ipc.printReceipt(receipt);
        } catch (printErr) {
          printError = printErr instanceof Error ? printErr.message : String(printErr);
        }

        // Tampilkan TEPAT SATU pop-up struk (ReceiptPreviewModal)
        // Kasir langsung melihat rincian struk lengkap, nomor invoice, kembalian,
        // dan tombol Selesai / Transaksi Baru (Enter).
        openReceiptPreview(receipt, outcome, printError);
      } catch (err) {
        if (err instanceof IpcError && err.code === "PriceChanged" && err.updatedTotal !== undefined) {
          localStorage.removeItem(paymentStorageKey);
          setPendingPayment(null);
          setRevisedPayment({
            cart,
            total: err.updatedTotal,
            previousTotal: pendingPayment?.request.expected_total ?? confirmedTotal,
            cashReceived,
          });
          setPaymentError(null);
          setPaymentModalOpen(true);
          return;
        }
        if (err instanceof IpcError && err.code === "PaymentBeforeRestore") {
          setPaymentNeedsReconciliation(true);
        }
        const rejected = err instanceof IpcError
          && (err.code === "Validation" || err.code === "NotFound"
            || (err.code === "Conflict" && !err.message.startsWith("ID pembayaran")));
        if (rejected) {
          localStorage.removeItem(paymentStorageKey);
          setPendingPayment(null);
        }
        playErrorBeep();
        const msg = attempted
          ? (err instanceof Error ? err.message : String(err))
          : "Pembayaran belum dikirim. Aplikasi gagal menyimpan data percobaan pembayaran.";
        setPaymentError(msg);
        showBanner("error", msg);
      } finally {
        setSubmittingSale(false);
        isSubmittingCheckoutRef.current = false;
      }
    },
    [cart, pendingPayment, paymentStorageKey, confirmedTotal, openReceiptPreview, setCart, showBanner, terminalStatus?.restore_generation]
  );

  // Reprint last receipt (F10)
  const handleReprintLastReceipt = useCallback(async () => {
    try {
      let targetSaleId = lastCompletedSaleId;
      if (!targetSaleId) {
        const today = await ipc.listTodaySales();
        const latestCompleted = today.find(
          (s) => s.sale.status === "COMPLETED"
        );
        if (!latestCompleted) {
          showBanner(
            "warning",
            "Belum ada transaksi selesai hari ini untuk dicetak ulang."
          );
          return;
        }
        targetSaleId = latestCompleted.sale.id;
      }
      const receipt = await ipc.getSaleReceipt(targetSaleId, true);
      const outcome = await ipc.printReceipt(receipt);
      openReceiptPreview(receipt, outcome);
      showBanner("success", "Cetakan ulang struk terakhir berhasil diproses.");
    } catch (err) {
      playErrorBeep();
      showBanner(
        "error",
        `Gagal cetak ulang struk: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }, [lastCompletedSaleId, openReceiptPreview, showBanner]);

  // Open Held Bills modal (F4 or F5)
  const handleOpenHoldModal = useCallback(() => {
    if (scansInProgress.current > 0) {
      showBanner("warning", "Tunggu semua hasil scan muncul sebelum menahan keranjang.");
      return;
    }
    if (currentCart.current.length === 0) {
      showBanner(
        "warning",
        "Keranjang masih kosong. Tambahkan produk sebelum menahan transaksi (Hold)."
      );
      return;
    }
    setHeldModalMode("HOLD");
  }, [showBanner]);

  const handleOpenRecallModal = useCallback(async () => {
    if (scansInProgress.current > 0 || currentCart.current.length > 0) {
      showBanner("warning", "Selesaikan atau tahan keranjang aktif sebelum memanggil transaksi lain.");
      return;
    }
    setRecallError(null);
    setHeldModalMode("RECALL");
    setLoadingHeldBills(true);
    try {
      const list = await ipc.listHeldBills();
      setHeldBills(list);
    } catch (err) {
      showBanner(
        "error",
        `Gagal memuat transaksi ditahan: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setLoadingHeldBills(false);
    }
  }, [showBanner]);

  // Open Today's Sales & Void drawer (F6)
  const handleOpenTodaySales = useCallback(async () => {
    setTodaySalesOpen(true);
    setLoadingTodaySales(true);
    try {
      const sales = await ipc.listTodaySales();
      setTodaySales(sales);
    } catch (err) {
      showBanner(
        "error",
        `Gagal memuat riwayat transaksi hari ini: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    } finally {
      setLoadingTodaySales(false);
    }
  }, [showBanner]);

  const openPayment = () => {
    if (scansInProgress.current > 0) {
      showBanner("warning", "Tunggu semua hasil pindai muncul sebelum membayar.");
      return;
    }
    if (cart.length === 0) {
      showBanner("warning", "Keranjang belanja masih kosong.");
      return;
    }
    setPaymentError(null);
    setPaymentModalOpen(true);
  };

  // Keyboard shortcuts hook
  usePosShortcuts({
    enabled: !pendingPayment && !submittingSale,
    isModalOpen: isAnyModalOpen || editingProductId !== null,
    onFocusSearch: () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    },
    onEditSelectedQty: () => {
      const target = cart[selectedIndex];
      if (target) {
        setEditingProductId(target.product.id);
      }
    },
    onHoldBill: handleOpenHoldModal,
    onOpenHeldBills: () => {
      void handleOpenRecallModal();
    },
    onOpenTodaySales: () => {
      void handleOpenTodaySales();
    },
    onCashMovement: () => {
      if (activeShift) {
        setCashMovementModalOpen(true);
      } else {
        setShiftOpenModalOpen(true);
      }
    },
    onOpenPaymentModal: openPayment,
    onQuickExactCash: openPayment,
    onReprintLastReceipt: () => {
      void handleReprintLastReceipt();
    },
    onMoveSelectionUp: () => {
      setSelectedIndex((prev) => Math.max(0, prev - 1));
    },
    onMoveSelectionDown: () => {
      setSelectedIndex((prev) =>
        Math.min(Math.max(0, cart.length - 1), prev + 1)
      );
    },
    onDeleteSelectedItem: () => {
      const target = cart[selectedIndex];
      if (target) {
        setCart((prev) =>
          prev.filter((i) => i.product.id !== target.product.id)
        );
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      }
    },
    onEscape: () => {
      if (editingProductId) {
        setEditingProductId(null);
      } else if (searchDropdownOpen || searchQuery) {
        setSearchDropdownOpen(false);
        setSearchQuery("");
        searchInputRef.current?.focus();
      } else {
        searchInputRef.current?.focus();
      }
    },
  });

  // Search box keyboard navigation
  const handleSearchKeyDown = async (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (
      e.key === "ArrowDown" &&
      searchDropdownOpen &&
      searchResults.length > 0
    ) {
      e.preventDefault();
      setDropdownIndex((prev) => (prev + 1) % searchResults.length);
      return;
    }
    if (e.key === "ArrowUp" && searchDropdownOpen && searchResults.length > 0) {
      e.preventDefault();
      setDropdownIndex(
        (prev) => (prev - 1 + searchResults.length) % searchResults.length
      );
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const query = searchQuery.trim();
      if (!query) return;

      await handleScanCode(query, searchResults[dropdownIndex] ?? searchResults[0]);
    }
  };

  if (pendingPayment) {
    return (
      <section className="m-auto max-w-lg rounded-xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-sm">
        <h1 className="text-lg font-bold">Konfirmasi pembayaran</h1>
        <p className="mt-2 text-sm text-zinc-700" role="status">
          {submittingSale
            ? "Memeriksa pembayaran di Server Terminal…"
            : paymentNeedsReconciliation
              ? "Database telah dipulihkan. Cocokkan pembayaran ini dengan riwayat sebelum pemulihan dan uang fisik."
              : "Status pembayaran belum diketahui. Periksa kembali pembayaran ini sebelum melayani transaksi berikutnya."}
        </p>
        <p className="mt-2 text-sm">ID pembayaran <span className="select-all font-mono">{pendingPayment.request.payment_id}</span></p>
        <p className="mt-2 text-sm">Tunai diterima: {formatRupiah(pendingPayment.request.cash_received)}</p>
        {paymentError && <p role="alert" className="mt-2 text-sm text-red-800">{paymentError}</p>}
        <button
          type="button"
          disabled={submittingSale}
          ref={retryPaymentButton}
          onClick={() => void executeCheckout(pendingPayment.request.cash_received)}
          className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          Periksa ulang pembayaran
        </button>
        {paymentNeedsReconciliation && (
          <button
            type="button"
            disabled={submittingSale}
            onClick={() => {
              if (!window.confirm("Sudah mencocokkan pembayaran ini bersama Admin? ID pembayaran akan disimpan sebagai arsip lokal.")) return;
              try {
                localStorage.setItem(`muditamart:reconciled-payment:${pendingPayment.request.payment_id}`, JSON.stringify(pendingPayment));
                localStorage.removeItem(paymentStorageKey);
                setPendingPayment(null);
                setPaymentNeedsReconciliation(false);
                setPaymentError(null);
                setPaymentModalOpen(false);
                setCart([]);
              } catch {
                setPaymentError("Arsip pembayaran belum tersimpan. Hubungi Admin sebelum melanjutkan.");
              }
            }}
            className="mt-2 block text-sm font-semibold text-zinc-800 underline"
          >
            Konfirmasi rekonsiliasi dan mulai transaksi baru
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-zinc-100/70 select-none">
      <div className="register-grid flex-1 gap-3 p-3 min-h-0">
        {/* LEFT COLUMN (8 cols / ~67%): Search Bar + Alert Banner + Cart Table */}
        <div className="flex flex-col gap-2.5 min-h-0 min-w-0">
          {/* Search & Barcode Input Bar */}
          <div className="relative z-20">
            <div className="register-search flex flex-wrap items-center bg-white border border-zinc-300 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-500/20 rounded-xl shadow-2xs px-3.5 py-2 transition-colors">
              <label htmlFor="register-search" className="mr-2.5 flex shrink-0 items-center gap-2 text-sm font-semibold">
                <Search className="size-4 text-zinc-600" aria-hidden="true" />
                Pindai atau cari barang
              </label>
              <input
                ref={searchInputRef}
                id="register-search"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={searchDropdownOpen && searchResults.length > 0}
                aria-controls="register-search-listbox"
                aria-activedescendant={
                  searchDropdownOpen && searchResults[dropdownIndex]
                    ? `register-search-option-${searchResults[dropdownIndex].id}`
                    : undefined
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => void handleSearchKeyDown(e)}
                placeholder="Nama, SKU, atau barcode"
                className="min-w-0 flex-1 text-sm font-medium text-zinc-900 placeholder:text-ink-muted focus:outline-none bg-transparent"
              />
              <div className="flex items-center gap-2 ml-2 shrink-0">
                <kbd className="kbd-key">F1</kbd>
              </div>
            </div>

            {/* Autocomplete Search Results Dropdown */}
            {searchDropdownOpen && searchResults.length > 0 && (
              <div
                id="register-search-listbox"
                role="listbox"
                aria-label="Hasil pencarian produk"
                className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-zinc-300 overflow-hidden max-h-80 overflow-y-auto z-30 divide-y divide-zinc-100"
              >
                {searchResults.map((prod, idx) => {
                  const isOut = prod.stock <= 0;
                  const isLow = prod.stock > 0 && prod.stock <= 5;
                  const isActiveRow = idx === dropdownIndex;

                  return (
                    <button
                      key={prod.id}
                      ref={(el) => {
                        dropdownItemRefs.current[idx] = el;
                      }}
                      id={`register-search-option-${prod.id}`}
                      role="option"
                      aria-selected={isActiveRow}
                      type="button"
                      onMouseEnter={() => setDropdownIndex(idx)}
                      onClick={() => handleAddProductObject(prod)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 border-l-4 transition-colors cursor-pointer ${
                        isActiveRow
                          ? "bg-brand-100 border-l-brand-700 ring-1 ring-inset ring-brand-400/70"
                          : "bg-white border-l-transparent hover:bg-zinc-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`font-bold text-sm flex items-center gap-2 ${
                            isActiveRow ? "text-brand-950" : "text-zinc-900"
                          }`}
                        >
                          <span className="truncate">{prod.name}</span>
                          {prod.discount_type !== "NONE" &&
                            prod.discount_value > 0 && (
                              <span className="shrink-0 text-xs font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300">
                                PROMO
                              </span>
                            )}
                        </div>
                        <div
                          className={`text-xs font-mono ${
                            isActiveRow ? "text-brand-800 font-medium" : "text-zinc-500"
                          }`}
                        >
                          SKU: {prod.sku}
                          {prod.barcode ? ` • Barcode: ${prod.barcode}` : ""}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                            isOut
                              ? "bg-rose-50 text-rose-800 border-rose-300"
                              : isLow
                              ? "bg-amber-50 text-amber-800 border-amber-300"
                              : isActiveRow
                              ? "bg-white/90 text-brand-900 border-brand-300"
                              : "bg-zinc-100 text-zinc-700 border-zinc-200/70"
                          }`}
                        >
                          {isOut
                            ? "HABIS (0)"
                            : `Stok: ${prod.stock} ${prod.unit}`}
                        </span>
                        <span
                          className={`font-mono font-bold text-sm tabular-nums w-28 text-right ${
                            isActiveRow ? "text-brand-950" : "text-zinc-900"
                          }`}
                        >
                          {formatRupiah(prod.selling_price)}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`inline-flex items-center justify-center rounded-md px-2 py-0.5 font-mono text-xs font-bold transition-opacity ${
                            isActiveRow
                              ? "bg-brand-700 text-white shadow-2xs opacity-100"
                              : "opacity-0 pointer-events-none select-none"
                          }`}
                        >
                          ↵ Enter
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inline Feedback / Stock Error Banner */}
          {alertBanner && (
            <div
              role={alertBanner.type === "error" ? "alert" : "status"}
              className={`px-4 py-2.5 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-2xs ${
                alertBanner.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : alertBanner.type === "warning"
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-800"
              }`}
            >
              <div className="flex items-center gap-2">
                {alertBanner.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{alertBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setAlertBanner(null)}
                className="text-xs underline ml-4 opacity-75 hover:opacity-100 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Cart Table */}
          <CartTable
            items={cart}
            selectedIndex={selectedIndex}
            editingProductId={editingProductId}
            highlightedProductId={highlightedProductId}
            onSelectRow={(idx) => setSelectedIndex(idx)}
            onStartEditQty={(productId) => setEditingProductId(productId)}
            onCommitQty={(productId, newQty) => {
              const result = updateCartItemQuantity(currentCart.current, productId, newQty);
              if (result.error) {
                playErrorBeep();
                showBanner("warning", result.error);
              }
              setCart(result.items);
              setEditingProductId(null);
            }}
            onCancelEditQty={() => setEditingProductId(null)}
            onRemoveItem={(productId) => {
              setCart((prev) => prev.filter((i) => i.product.id !== productId));
              setSelectedIndex((prev) => Math.max(0, prev - 1));
            }}
          />
        </div>

        {/* RIGHT COLUMN (4 cols / ~33%): Clean Crisp Light Summary with Logo Green & Gold Accents */}
        <div className="flex min-h-0 min-w-0 flex-col justify-between rounded-2xl border border-zinc-200/90 bg-white p-3 text-zinc-900">
          {/* Top Summary Section */}
          <div className="shrink-0 space-y-2 pb-2">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h2 className="text-sm font-semibold text-zinc-900">Ringkasan</h2>
                <p className="text-xs text-zinc-600">
                  {totals.totalItemsCount} jenis, {totals.totalUnitsQty} unit
                </p>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => {
                    if (scansInProgress.current > 0) return;
                    setCart([]);
                    setSelectedIndex(0);
                  }}
                  className="flex items-center gap-1 text-xs text-ink-muted hover:text-rose-800 transition-colors cursor-pointer"
                  title="Kosongkan Keranjang"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Kosongkan
                </button>
              )}
            </div>

            {/* Subtotal & Discount Breakdown */}
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-zinc-600">
                <span className="font-medium">Subtotal</span>
                <span className="font-mono font-bold text-zinc-900 tabular-nums">
                  {formatRupiah(totals.subtotalGross)}
                </span>
              </div>
              <div className="flex items-center justify-between text-ink-warning">
                <span className="font-medium">Diskon</span>
                <span className="font-mono font-bold text-ink-warning tabular-nums">
                  - {formatRupiah(totals.discountTotal)}
                </span>
              </div>
            </div>

            {/* Giant Grand Total Display — Mudita Green & Warm Gold Accent */}
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3">
              <p className="text-sm font-semibold text-emerald-800">Total tagihan</p>
              <div className="register-total mt-1 font-mono font-bold text-emerald-950 tabular-nums">
                {formatRupiah(totals.totalAmount)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs">
              <span className="text-zinc-700">
                {activeShift ? `Modal awal: ${formatRupiah(activeShift.opening_float)}` : "Buka shift untuk melayani"}
              </span>
              {activeShift ? (
                <button
                  type="button"
                  onClick={() => setShiftCloseSnapshot(activeShift)}
                  className="py-1 px-2.5 bg-zinc-900 hover:bg-black text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Tutup shift (Z)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShiftOpenModalOpen(true)}
                  className="py-1 px-2.5 bg-action hover:bg-teal-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Buka shift
                </button>
              )}
            </div>

          </div>

          {/* Secondary Operational Buttons (Hold, Recall, Today's Sales/Void, Mutasi Kas F7, Reprint, Laporan X) */}
          <div className="min-h-0 flex-1 grid grid-cols-2 content-start gap-1.5 overflow-y-auto px-0.5 py-1">
            <button
              type="button"
              onClick={handleOpenHoldModal}
              disabled={cart.length === 0}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] disabled:opacity-40 border border-zinc-200 text-left text-xs font-semibold text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="flex items-center gap-1.5">
                <PauseCircle className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                Tahan
              </span>
              <kbd className="kbd-key">F4</kbd>
            </button>

            <button
              type="button"
              onClick={() => void handleOpenRecallModal()}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] border border-zinc-200 text-left text-xs font-semibold text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                Panggil ({heldBills.length})
              </span>
              <kbd className="kbd-key">F5</kbd>
            </button>

            <button
              type="button"
              onClick={() => void handleOpenTodaySales()}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] border border-zinc-200 text-left text-xs font-semibold text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                Riwayat
              </span>
              <kbd className="kbd-key">F6</kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeShift) {
                  setCashMovementModalOpen(true);
                } else {
                  setShiftOpenModalOpen(true);
                }
              }}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] border border-zinc-200 text-left text-xs font-semibold text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                Mutasi Kas
              </span>
              <kbd className="kbd-key">F7</kbd>
            </button>

            <button
              type="button"
              onClick={() => void handleReprintLastReceipt()}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] border border-zinc-200 text-left text-xs font-semibold text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                Cetak ulang
              </span>
              <kbd className="kbd-key">F10</kbd>
            </button>

            <button
              type="button"
              disabled={!activeShift}
              onClick={() => void handlePrintXReport()}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] disabled:opacity-40 border border-zinc-200 text-left text-xs font-semibold text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                Laporan X
              </span>
            </button>

            {canViewReports && onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab("REPORTS")}
                className="col-span-2 flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 active:bg-emerald-200 active:scale-[0.98] border border-emerald-200 text-left text-xs font-semibold text-emerald-900 transition-colors cursor-pointer shadow-2xs"
              >
                <span className="flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  Buka laporan lengkap
                </span>
              </button>
            )}
          </div>

          {/* Primary Checkout CTAs */}
          <div className="shrink-0 flex flex-col gap-1.5 border-t border-zinc-200 pt-2">
            <button
              type="button"
              disabled={cart.length === 0 || submittingSale || scanning}
              onClick={openPayment}
              className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg bg-action px-3 text-base font-semibold text-white hover:bg-action-hover disabled:bg-zinc-100 disabled:text-zinc-600 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Banknote className="w-5 h-5 text-emerald-100" />
                Bayar tunai
              </span>
              <kbd className="kbd-key-dark">F8</kbd>
            </button>

            <button
              type="button"
              disabled={cart.length === 0 || submittingSale || scanning}
              onClick={openPayment}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-100 disabled:bg-zinc-100 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-900" />
                {priceReview ? "Tinjau total baru" : "Uang pas"}
              </span>
              <kbd className="kbd-key">F9</kbd>
            </button>
          </div>
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-white px-4 py-1.5 text-xs text-zinc-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span><kbd className="kbd-key">↑</kbd> <kbd className="kbd-key">↓</kbd> Pilih baris</span>
          <span><kbd className="kbd-key">Del</kbd> Hapus barang</span>
        </div>
        <span>Mudita Mart {APP_VERSION_LABEL}</span>
      </footer>

      {/* Payment Modal (F8 / F9) */}
      <PaymentModal
        isOpen={paymentModalOpen}
        totalAmount={confirmedTotal}
        previousTotal={priceReview?.previousTotal}
        receivedBeforeReview={priceReview?.cashReceived}
        submitting={submittingSale}
        errorMessage={paymentError}
        onClose={() => setPaymentModalOpen(false)}
        onConfirmCashPayment={(cashReceived) => {
          void executeCheckout(cashReceived);
        }}
      />

      {/* Hold / Recall Modal (F4 / F5) */}
      <HeldBillsModal
        isOpen={heldModalMode !== null || pendingRecallId !== null}
        mode={heldModalMode || "RECALL"}
        currentCart={cart}
        heldBills={heldBills}
        loading={loadingHeldBills}
        recalling={recalling}
        pendingRecallId={pendingRecallId}
        recallError={recallError}
        onClose={() => {
          if (!recallingHeldBill.current && !pendingRecallId) setHeldModalMode(null);
        }}
        onConfirmHold={async (holdLabel) => {
          try {
            await ipc.createHeldBill({
              hold_label: holdLabel,
              items: cart.map((item) => ({
                product_id: item.product.id,
                quantity: item.quantity,
              })),
            });
            setCart([]);
            setSelectedIndex(0);
            setHeldModalMode(null);
            await refreshHeldBills();
            showBanner(
              "success",
              `Transaksi "${holdLabel}" berhasil ditahan (Hold Bill).`
            );
          } catch (err) {
            showBanner(
              "error",
              `Gagal menahan transaksi: ${
                err instanceof Error ? err.message : String(err)
              }`
            );
          }
        }}
        onRecallBill={async (billId) => {
          if (recallingHeldBill.current || cart.length > 0 || (pendingRecallId && pendingRecallId !== billId)) return;
          recallingHeldBill.current = true;
          setRecalling(true);
          setRecallError(null);
          try {
            localStorage.setItem(recallStorageKey, billId);
            setPendingRecallId(billId);
            const recalled = await ipc.consumeHeldBill(billId);
            const recalledCart: CartItem[] = [];

            for (const item of recalled.held_bill.items) {
              if (!item.is_active || item.current_stock <= 0) {
                continue;
              }
              const clampedQty = Math.min(item.quantity, item.current_stock);
              const prod: Product = {
                id: item.product_id,
                sku: item.sku,
                barcode: item.barcode,
                name: item.product_name,
                category_name: "Umum",
                unit: item.unit,
                cost_price: 0,
                selling_price: item.selling_price,
                discount_type: item.discount_type,
                discount_value: item.discount_value,
                unit_discount_amount: item.unit_discount_amount,
                effective_unit_price: item.effective_unit_price,
                stock: item.current_stock,
                is_active: item.is_active,
                price_tiers: item.price_tiers,
                created_at: "",
                updated_at: "",
              };
              recalledCart.push({ product: prod, quantity: clampedQty });
            }

            localStorage.removeItem(recallStorageKey);
            setPendingRecallId(null);
            setCart(recalledCart);
            setSelectedIndex(0);
            setHeldModalMode(null);
            await refreshHeldBills();

            if (recalled.warnings.length > 0) {
              showBanner(
                "warning",
                `Transaksi dipanggil dengan penyesuaian stok: ${recalled.warnings.join(
                  "; "
                )}`
              );
            } else {
              showBanner(
                "success",
                `Transaksi "${
                  recalled.held_bill.hold_label || "Pelanggan Umum"
                }" berhasil dipanggil ke keranjang.`
              );
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            setRecallError(message);
            if (err instanceof IpcError && (err.code === "NotFound" || err.code === "Conflict")) {
              localStorage.removeItem(recallStorageKey);
              setPendingRecallId(null);
              showBanner("error", message);
              void refreshHeldBills();
            }
          } finally {
            recallingHeldBill.current = false;
            setRecalling(false);
          }
        }}
        onDeleteBill={async (billId) => {
          try {
            await ipc.deleteHeldBill(billId);
            const updated = await ipc.listHeldBills();
            setHeldBills(updated);
          } catch (err) {
            showBanner(
              "error",
              `Gagal menghapus transaksi ditahan: ${
                err instanceof Error ? err.message : String(err)
              }`
            );
          }
        }}
      />

      {/* Today's Sales & Void Drawer (F6) */}
      <TodaySalesDrawer
        isOpen={todaySalesOpen}
        sales={todaySales}
        loading={loadingTodaySales}
        onClose={() => setTodaySalesOpen(false)}
        onReprintSale={async (saleId) => {
          try {
            const receipt = await ipc.getSaleReceipt(saleId, true);
            const outcome = await ipc.printReceipt(receipt);
            openReceiptPreview(receipt, outcome);
          } catch (err) {
            showBanner(
              "error",
              `Gagal mencetak ulang: ${
                err instanceof Error ? err.message : String(err)
              }`
            );
          }
        }}
        onVoidSale={async (saleId, adminPin, voidReason) => {
          await ipc.voidSale({
            sale_id: saleId,
            admin_pin: adminPin,
            void_reason: voidReason,
          });
          const updated = await ipc.listTodaySales();
          setTodaySales(updated);
          showBanner(
            "success",
            "Transaksi berhasil dibatalkan (Void) & stok dikembalikan."
          );
        }}
        onOpenReports={
          canViewReports && onNavigateTab
            ? () => {
                setTodaySalesOpen(false);
                onNavigateTab("REPORTS");
              }
            : undefined
        }
      />

      {/* Shift Open Modal (Barrier modal if cashier has no active shift) */}
      <ShiftOpenModal
        isOpen={
          !suppressShiftBarrier &&
          !shiftCloseSnapshot &&
          (shiftOpenModalOpen ||
            (!loadingShift && user?.role === "CASHIER" && !activeShift))
        }
        isBarrier={
          !suppressShiftBarrier &&
          !shiftCloseSnapshot &&
          !loadingShift &&
          user?.role === "CASHIER" &&
          !activeShift
        }
        cashierName={user?.full_name || "Kasir"}
        terminalName={terminalStatus?.config.terminal_name || "Kasir"}
        lanConnected={terminalStatus?.lan_connected ?? true}
        onShiftOpened={async (shift) => {
          await refreshActiveShift();
          setShiftOpenModalOpen(false);
          showBanner(
            "success",
            `Shift kasir dibuka dengan modal kas ${formatRupiah(
              shift.opening_float
            )}.`
          );
        }}
        onClose={() => setShiftOpenModalOpen(false)}
        onLogout={() => {
          void logout();
        }}
      />

      {/* Shift Close Modal (Blind Close & Z-Report) */}
      {shiftCloseSnapshot && (
        <ShiftCloseModal
          isOpen={shiftCloseModalOpen}
          activeShift={shiftCloseSnapshot}
          onClose={() => setShiftCloseSnapshot(null)}
          onShiftClosed={async (_shift, report) => {
            await refreshActiveShift();
            showBanner(
              "success",
              `Shift kasir (${report.shift.cashier_name_snapshot}) berhasil ditutup. Laporan Z telah diproses.`
            );
          }}
        />
      )}

      {/* Cash In / Cash Out Modal (F7) */}
      {activeShift && (
        <CashMovementModal
          isOpen={cashMovementModalOpen}
          activeShift={activeShift}
          onClose={() => setCashMovementModalOpen(false)}
          onMovementRecorded={async (movement) => {
            await refreshActiveShift();
            setCashMovementModalOpen(false);
            showBanner(
              "success",
              `${
                movement.movement_type === "CASH_IN" ? "Kas Masuk" : "Kas Keluar"
              } sebesar ${formatRupiah(movement.amount)} tercatat.`
            );
          }}
        />
      )}
    </div>
  );
};
