import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { AdjustmentHistoryPanel } from "../components/stock/AdjustmentHistoryPanel";
import { ApprovalQueueView } from "../components/stock/ApprovalQueueView";
import { MassOpnameView } from "../components/stock/MassOpnameView";
import { QuickAdjustmentForm } from "../components/stock/QuickAdjustmentForm";
import { useAuth } from "../context/AuthContext";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner";
import { ipc } from "../services/ipc";
import type {
  AdjustmentType,
  Product,
  StockAdjustment,
  StockAdjustmentRequest,
  StockAdjustmentResult,
} from "../types/domain";
import { formatRupiah } from "../utils/posCalculator";
import { playErrorBeep, playScanSuccessBeep } from "../utils/sound";
import {
  ADJUSTMENT_META,
  DEFAULT_STOCK_APPROVAL_THRESHOLDS,
  computeAdjustmentPreview,
  findExactProductByCode,
  type StockApprovalThresholds,
} from "../utils/stockAdjustment";

type StockTab = "AD_HOC" | "MASS_OPNAME" | "APPROVALS";

export const StockAdjustmentPage: React.FC = () => {
  const { user, isAdmin, canViewCostPrice } = useAuth();
  const [activeTab, setActiveTab] = useState<StockTab>("AD_HOC");

  const [products, setProducts] = useState<Product[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [pendingRequests, setPendingRequests] = useState<
    StockAdjustmentRequest[]
  >([]);
  const [thresholds, setThresholds] = useState<StockApprovalThresholds>(
    DEFAULT_STOCK_APPROVAL_THRESHOLDS,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [approvalModalOpen, setApprovalModalOpen] = useState<boolean>(false);

  // Quick Adjustment Form State
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [adjustmentType, setAdjustmentType] =
    useState<AdjustmentType>("RESTOCK");
  const [quantityInput, setQuantityInput] = useState<string>("1");
  const [note, setNote] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodList, adjList, reqList, settings] = await Promise.all([
        ipc.listProducts({ only_active: true }),
        ipc.listStockAdjustments(null),
        ipc.listStockAdjustmentRequests("PENDING").catch(() => []),
        ipc.getStoreSettings().catch(() => null),
      ]);
      setProducts(prodList);
      setAdjustments(adjList);
      setPendingRequests(reqList);
      if (settings) {
        setThresholds({
          amountThreshold: settings.stock_approval_amount_threshold,
          percentThreshold: settings.stock_approval_percent_threshold,
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const handleSelectProduct = useCallback(
    (product: Product | null, focusQty = true) => {
      setSelectedProductId(product ? product.id : "");
      if (product) {
        setQuantityInput(
          adjustmentType === "CORRECTION" ? String(product.stock) : "1",
        );
        if (focusQty) {
          requestAnimationFrame(() => {
            qtyInputRef.current?.focus();
            qtyInputRef.current?.select();
          });
        }
      } else {
        setQuantityInput("1");
      }
    },
    [adjustmentType],
  );

  const handleSelectProductById = useCallback(
    (productId: string) => {
      const found = products.find((p) => p.id === productId);
      if (found) {
        handleSelectProduct(found, true);
      }
    },
    [products, handleSelectProduct],
  );

  const handleChangeAdjustmentType = useCallback(
    (nextType: AdjustmentType) => {
      setAdjustmentType(nextType);
      if (nextType === "CORRECTION") {
        setQuantityInput(selectedProduct ? String(selectedProduct.stock) : "");
      } else {
        setQuantityInput("1");
      }
    },
    [selectedProduct],
  );

  // Global USB Barcode Scanner pada Tab Ubah Stok Cepat
  useBarcodeScanner({
    enabled: activeTab === "AD_HOC" && !approvalModalOpen,
    onScan: (barcode) => {
      const localMatch = findExactProductByCode(products, barcode);
      if (localMatch) {
        playScanSuccessBeep();
        setFeedback(null);
        handleSelectProduct(localMatch, true);
        return;
      }

      void ipc
        .findProductByCode(barcode)
        .then((remoteMatch) => {
          playScanSuccessBeep();
          setFeedback(null);
          setProducts((prev) =>
            prev.some((p) => p.id === remoteMatch.id)
              ? prev
              : [remoteMatch, ...prev],
          );
          handleSelectProduct(remoteMatch, true);
        })
        .catch(() => {
          playErrorBeep();
          setFeedback({
            type: "error",
            message: `Barcode "${barcode}" tidak ditemukan pada katalog produk aktif.`,
          });
        });
    },
  });

  const handleQuickSubmit = async () => {
    if (!selectedProduct) return;
    const preview = computeAdjustmentPreview(
      selectedProduct,
      adjustmentType,
      quantityInput,
    );
    if (!preview.isValid) {
      setFeedback({
        type: "error",
        message: preview.errorMessage ?? "Periksa kembali jumlah perubahan stok.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res: StockAdjustmentResult = await ipc.createStockAdjustment({
        product_id: selectedProduct.id,
        adjustment_type: adjustmentType,
        quantity: preview.requestQuantity,
        note: note.trim() || ADJUSTMENT_META[adjustmentType].label,
      });

      setNote("");
      await loadData();

      if (res.outcome_type === "PendingApproval") {
        const deltaLabel =
          preview.signedDelta > 0
            ? `+${preview.signedDelta}`
            : String(preview.signedDelta);
        setFeedback({
          type: "warning",
          message: `Pengajuan ${ADJUSTMENT_META[adjustmentType].label.toLowerCase()} "${selectedProduct.name}" (${deltaLabel} ${selectedProduct.unit}) mencapai batas persetujuan toko (${formatRupiah(thresholds.amountThreshold)} / ${thresholds.percentThreshold}%) dan masuk ke tab Menunggu Persetujuan.`,
        });
      } else {
        playScanSuccessBeep();
        setFeedback({
          type: "success",
          message: `Stok "${selectedProduct.name}" diperbarui: ${res.adjustment.stock_before} → ${res.adjustment.stock_after} ${selectedProduct.unit}.`,
        });
        setQuantityInput(
          adjustmentType === "CORRECTION"
            ? String(res.adjustment.stock_after)
            : "1",
        );
      }
    } catch (err) {
      playErrorBeep();
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-zinc-100/70 space-y-5">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-zinc-900 tracking-tight">
            Penyesuaian Stok
          </h1>
          <p className="text-xs text-zinc-600 mt-0.5">
            Catat barang masuk, barang rusak atau hilang, samakan stok fisik rak, dan kelola stok opname.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-xs font-bold text-zinc-700 shadow-2xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Muat Ulang
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : feedback.type === "warning"
                ? "bg-amber-50 border-amber-200 text-amber-950"
                : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {feedback.type === "warning" ? (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            ) : feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Tab Navigation */}
      <div
        role="tablist"
        aria-label="Mode penyesuaian stok"
        className="inline-flex flex-wrap items-center gap-1 bg-white p-1.5 rounded-xl border border-zinc-200 shadow-2xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "AD_HOC"}
          onClick={() => setActiveTab("AD_HOC")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "AD_HOC"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          Ubah Stok Cepat
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "MASS_OPNAME"}
          onClick={() => setActiveTab("MASS_OPNAME")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "MASS_OPNAME"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Stok Opname Massal
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "APPROVALS"}
          onClick={() => setActiveTab("APPROVALS")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "APPROVALS"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Menunggu Persetujuan
          {pendingRequests.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold tabular-nums ${
                activeTab === "APPROVALS"
                  ? "bg-white/20 text-white"
                  : "bg-rose-600 text-white"
              }`}
            >
              {pendingRequests.length}
            </span>
          )}
        </button>
      </div>

      {/* Konten Tab Aktif */}
      {activeTab === "MASS_OPNAME" ? (
        <MassOpnameView
          products={products}
          onSessionCommitted={() => void loadData()}
        />
      ) : activeTab === "APPROVALS" ? (
        <ApprovalQueueView
          requests={pendingRequests}
          isAdmin={isAdmin}
          thresholds={thresholds}
          onModalOpenChange={setApprovalModalOpen}
          onResolved={(message) => {
            setFeedback({ type: "success", message });
            void loadData();
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5">
            <QuickAdjustmentForm
              products={products}
              selectedProduct={selectedProduct}
              onSelectProduct={(prod) => handleSelectProduct(prod, true)}
              adjustmentType={adjustmentType}
              onChangeAdjustmentType={handleChangeAdjustmentType}
              quantityInput={quantityInput}
              onChangeQuantityInput={setQuantityInput}
              note={note}
              onChangeNote={setNote}
              submitting={submitting}
              onSubmit={() => void handleQuickSubmit()}
              userRole={user?.role}
              canViewCostPrice={canViewCostPrice}
              thresholds={thresholds}
              searchInputRef={searchInputRef}
              qtyInputRef={qtyInputRef}
            />
          </div>

          <div className="lg:col-span-7">
            <AdjustmentHistoryPanel
              adjustments={adjustments}
              loading={loading}
              selectedProduct={selectedProduct}
              onSelectProductById={handleSelectProductById}
            />
          </div>
        </div>
      )}
    </div>
  );
};
