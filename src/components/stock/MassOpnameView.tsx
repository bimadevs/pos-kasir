import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Barcode,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  KeyRound,
  Minus,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useBarcodeScanner } from "../../hooks/useBarcodeScanner";
import { ipc } from "../../services/ipc";
import type {
  OpnameSessionDetail,
  Product,
  StockOpnameItem,
} from "../../types/domain";
import { formatDateTimeId, formatRupiah } from "../../utils/posCalculator";
import { playErrorBeep, playScanSuccessBeep } from "../../utils/sound";
import {
  filterProductsForStockSearch,
  isValidAdminPin,
} from "../../utils/stockAdjustment";
import { ModalDialog } from "../layout/ModalDialog";

interface MassOpnameViewProps {
  products: readonly Product[];
  onSessionCommitted?: () => void;
}

interface OpnameQtyCellProps {
  item: StockOpnameItem;
  onCommitQty: (itemId: string, newCount: number) => void;
}

const OpnameQtyCell: React.FC<OpnameQtyCellProps> = ({ item, onCommitQty }) => {
  const [draft, setDraft] = useState<string>(String(item.physical_count));

  useEffect(() => {
    setDraft(String(item.physical_count));
  }, [item.physical_count]);

  const commitDraft = () => {
    const trimmed = draft.trim();
    if (trimmed === "") {
      setDraft(String(item.physical_count));
      return;
    }
    const parsed = Math.max(0, parseInt(trimmed, 10) || 0);
    if (parsed !== item.physical_count) {
      onCommitQty(item.id, parsed);
    } else {
      setDraft(String(item.physical_count));
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5 justify-center">
      <button
        type="button"
        aria-label={`Kurangi hitungan ${item.product_name}`}
        onClick={() =>
          onCommitQty(item.id, Math.max(0, item.physical_count - 1))
        }
        className="w-7 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 flex items-center justify-center cursor-pointer transition-colors"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={`Hitungan fisik ${item.product_name}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDraft();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "Escape") {
            setDraft(String(item.physical_count));
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="w-16 h-7 px-1.5 text-center font-mono font-bold text-xs tabular-nums text-zinc-900 bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
      />
      <button
        type="button"
        aria-label={`Tambah hitungan ${item.product_name}`}
        onClick={() => onCommitQty(item.id, item.physical_count + 1)}
        className="w-7 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 flex items-center justify-center cursor-pointer transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const MassOpnameView: React.FC<MassOpnameViewProps> = ({
  products,
  onSessionCommitted,
}) => {
  const [detail, setDetail] = useState<OpnameSessionDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Session Form State
  const [newSessionName, setNewSessionName] = useState<string>("");
  const [newSessionNotes, setNewSessionNotes] = useState<string>("");
  const [creatingSession, setCreatingSession] = useState<boolean>(false);

  // Scan & Count State
  const [scanInput, setScanInput] = useState<string>("");
  const [scanDropdownOpen, setScanDropdownOpen] = useState<boolean>(false);
  const [scanHighlightIdx, setScanHighlightIdx] = useState<number>(0);
  const [scanQuantity, setScanQuantity] = useState<string>("1");
  const [scanMode, setScanMode] = useState<"ADD" | "REPLACE">("ADD");
  const [scanning, setScanning] = useState<boolean>(false);
  const [lastCountedProductId, setLastCountedProductId] = useState<string | null>(
    null,
  );

  // Table Search & Filter State
  const [itemSearch, setItemSearch] = useState<string>("");
  const [itemFilter, setItemFilter] = useState<"ALL" | "DISCREPANCY" | "MATCH">(
    "ALL",
  );

  // Modals State
  const [commitModalOpen, setCommitModalOpen] = useState<boolean>(false);
  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false);
  const [canceling, setCanceling] = useState<boolean>(false);
  const [adminPin, setAdminPin] = useState<string>("");
  const [committing, setCommitting] = useState<boolean>(false);
  const [commitError, setCommitError] = useState<string | null>(null);

  const scanInputRef = useRef<HTMLInputElement | null>(null);

  const loadActiveSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let activeSessions = await ipc.listOpnameSessions("COUNTING");
      if (activeSessions.length === 0) {
        activeSessions = await ipc.listOpnameSessions("REVIEW");
      }
      const activeSession = activeSessions.find(
        (s) => s.status === "COUNTING" || s.status === "REVIEW",
      );
      if (activeSession) {
        const sessionDetail = await ipc.getOpnameSessionDetail(activeSession.id);
        if (
          sessionDetail.session.status === "COUNTING" ||
          sessionDetail.session.status === "REVIEW"
        ) {
          setDetail(sessionDetail);
        } else {
          setDetail(null);
        }
      } else {
        setDetail(null);
      }
    } catch (err) {
      setError(
        `Gagal memuat sesi stok opname: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActiveSession();
  }, [loadActiveSession]);

  useEffect(() => {
    if (detail) {
      scanInputRef.current?.focus();
    } else {
      const now = new Date();
      setNewSessionName(
        `Stok Opname ${now.toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}`,
      );
    }
  }, [detail]);

  const scanMatches = useMemo(() => {
    if (!scanInput.trim()) return [];
    return filterProductsForStockSearch(products, scanInput, 8);
  }, [products, scanInput]);

  useEffect(() => {
    setScanHighlightIdx(0);
  }, [scanInput]);

  const recordScanIdentifier = useCallback(
    async (identifier: string, qtyOverride?: number) => {
      if (!detail) return;
      const code = identifier.trim();
      if (!code) return;

      const qty =
        qtyOverride !== undefined
          ? qtyOverride
          : parseInt(scanQuantity, 10);
      const minQty = scanMode === "REPLACE" ? 0 : 1;
      if (Number.isNaN(qty) || qty < minQty) {
        setError(
          scanMode === "REPLACE"
            ? "Jumlah hitungan fisik tidak boleh negatif."
            : "Jumlah tambahan minimal 1 unit.",
        );
        return;
      }

      setScanning(true);
      setError(null);
      try {
        const recorded = await ipc.recordOpnameScan({
          session_id: detail.session.id,
          product_identifier: code,
          count_mode: scanMode,
          quantity: qty,
        });
        playScanSuccessBeep();
        setScanInput("");
        setScanDropdownOpen(false);
        setScanQuantity("1");
        setLastCountedProductId(recorded.product_id);
        setSuccessMsg(
          `"${recorded.product_name}" dicatat: hitungan fisik kini ${recorded.physical_count} ${recorded.unit}.`,
        );
        await loadActiveSession();
        scanInputRef.current?.focus();
      } catch (err) {
        playErrorBeep();
        setError(
          `Barang "${code}" gagal dicatat: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      } finally {
        setScanning(false);
      }
    },
    [detail, scanMode, scanQuantity, loadActiveSession],
  );

  // Global USB Barcode Scanner aktif saat sesi opname terbuka dan tidak ada modal
  useBarcodeScanner({
    enabled: Boolean(detail) && !commitModalOpen && !cancelModalOpen && !scanning,
    onScan: (barcode) => {
      void recordScanIdentifier(barcode);
    },
  });

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSessionName.trim()) {
      setError("Nama sesi opname wajib diisi.");
      return;
    }
    setCreatingSession(true);
    setError(null);
    try {
      await ipc.createOpnameSession({
        session_name: newSessionName.trim(),
        notes: newSessionNotes.trim() || null,
      });
      setSuccessMsg("Sesi stok opname dimulai. Anda sudah bisa memindai atau mencari barang.");
      await loadActiveSession();
    } catch (err) {
      setError(
        `Gagal memulai sesi opname: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      setCreatingSession(false);
    }
  };

  const handleScanFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (scanDropdownOpen && scanMatches[scanHighlightIdx]) {
      const chosen = scanMatches[scanHighlightIdx];
      void recordScanIdentifier(chosen.barcode || chosen.sku);
      return;
    }
    void recordScanIdentifier(scanInput);
  };

  const handleUpdateItemQty = useCallback(
    async (itemId: string, newCount: number) => {
      if (!detail || newCount < 0) return;
      try {
        await ipc.updateOpnameItemQty({
          item_id: itemId,
          physical_count: newCount,
        });
        await loadActiveSession();
      } catch (err) {
        setError(
          `Gagal memperbarui hitungan: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    },
    [detail, loadActiveSession],
  );

  const handleConfirmCancelSession = async () => {
    if (!detail) return;
    setCanceling(true);
    try {
      await ipc.cancelOpnameSession(
        detail.session.id,
        "Dibatalkan oleh pengguna",
      );
      setCancelModalOpen(false);
      setSuccessMsg("Sesi stok opname dibatalkan. Tidak ada stok produk yang berubah.");
      setDetail(null);
      await loadActiveSession();
    } catch (err) {
      setError(
        `Gagal membatalkan sesi: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    } finally {
      setCanceling(false);
    }
  };

  const handleCommitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (!isValidAdminPin(adminPin)) {
      setCommitError("PIN Admin harus terdiri dari 4 sampai 6 digit angka.");
      return;
    }

    setCommitting(true);
    setCommitError(null);
    try {
      const res = await ipc.commitOpnameSession({
        session_id: detail.session.id,
        admin_pin: adminPin.trim(),
      });
      setCommitModalOpen(false);
      setAdminPin("");
      setSuccessMsg(
        `Hasil stok opname "${res.session_name}" berhasil diterapkan ke inventaris.`,
      );
      setDetail(null);
      await loadActiveSession();
      onSessionCommitted?.();
    } catch (err) {
      setCommitError(
        err instanceof Error ? err.message : String(err),
      );
    } finally {
      setCommitting(false);
    }
  };

  const handleExportExcel = async () => {
    if (!detail) return;
    try {
      const { buildOpnameReportWorkbook, saveWorkbookAsFile } = await import(
        "../../utils/excelService"
      );
      const wb = buildOpnameReportWorkbook(detail.session, detail.items);
      const cleanName = detail.session.session_name.replace(
        /[^a-zA-Z0-9_-]/g,
        "_",
      );
      await saveWorkbookAsFile(
        wb,
        `Laporan_Opname_${cleanName}_${detail.session.id.slice(0, 8)}.xlsx`,
      );
    } catch {
      setError("Gagal mengekspor berkas Excel laporan opname.");
    }
  };

  const items = detail?.items ?? [];
  const surplusItems = items.filter((i) => i.discrepancy > 0);
  const deficitItems = items.filter((i) => i.discrepancy < 0);
  const matchItems = items.filter((i) => i.discrepancy === 0);
  const totalDiscrepancyCost = items.reduce(
    (sum, i) => sum + i.discrepancy_cost,
    0,
  );

  const filteredItems = items.filter((item) => {
    const q = itemSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.product_name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      (item.barcode && item.barcode.toLowerCase().includes(q));

    if (!matchesSearch) return false;
    if (itemFilter === "DISCREPANCY") return item.discrepancy !== 0;
    if (itemFilter === "MATCH") return item.discrepancy === 0;
    return true;
  });

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 space-y-4">
        <div className="h-5 bg-zinc-100 rounded-md w-56 animate-pulse" />
        <div className="h-24 bg-zinc-100 rounded-xl w-full animate-pulse" />
        <div className="h-48 bg-zinc-100 rounded-xl w-full animate-pulse" />
      </div>
    );
  }

  // Tampilan saat belum ada sesi opname aktif
  if (!detail) {
    return (
      <div className="space-y-4">
        {successMsg && (
          <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              aria-label="Tutup pesan"
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Tutup pesan"
              className="text-rose-700 hover:text-rose-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden">
          <div className="px-6 py-5 border-b border-zinc-200 flex items-center gap-3 bg-zinc-50/60">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5 text-teal-700" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 tracking-tight">
                Mulai Stok Opname Massal
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                Hitung stok fisik banyak barang sekaligus. Stok toko baru diperbarui setelah Admin menyetujui hasil akhir.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleCreateSession(e)}
            className="p-6 space-y-5"
          >
            <div>
              <label
                htmlFor="opname-session-name"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                Nama sesi opname
              </label>
              <input
                id="opname-session-name"
                type="text"
                required
                value={newSessionName}
                onChange={(e) => setNewSessionName(e.target.value)}
                placeholder="Contoh: Stok Opname Akhir Bulan November"
                className="w-full h-10 px-3.5 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="opname-session-notes"
                className="block text-xs font-semibold text-zinc-700 mb-1.5"
              >
                Catatan tambahan (opsional)
              </label>
              <textarea
                id="opname-session-notes"
                rows={2}
                value={newSessionNotes}
                onChange={(e) => setNewSessionNotes(e.target.value)}
                placeholder="Contoh: Cek rak minuman dan makanan ringan setelah toko tutup"
                className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 resize-none placeholder:text-ink-muted"
              />
            </div>

            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 text-xs text-zinc-700 space-y-1.5">
              <div className="font-bold text-zinc-900">Cara kerja stok opname</div>
              <ul className="list-disc list-inside space-y-1">
                <li>
                  Pindai barcode atau cari nama barang untuk mencatat jumlah fisik di rak.
                </li>
                <li>
                  Sistem menampilkan selisih lebih/kurang dan estimasi nilai HPP secara langsung.
                </li>
                <li>
                  Stok produk di kasir tetap aman hingga Admin menekan <strong>Terapkan Hasil Opname</strong> dengan PIN.
                </li>
              </ul>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingSession || !newSessionName.trim()}
                className="h-11 px-6 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
              >
                {creatingSession ? "Memulai sesi..." : "Mulai Sesi Opname"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Tampilan saat sesi opname sedang berjalan
  return (
    <div className="space-y-4">
      {successMsg && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Tutup pesan"
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Tutup pesan"
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bilah Status Sesi Aktif */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-extrabold text-zinc-900 truncate">
              {detail.session.session_name}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200">
              Sedang berlangsung
            </span>
          </div>
          <p className="text-xs text-zinc-600 mt-0.5">
            Dibuka oleh <strong className="text-zinc-900">{detail.session.creator_name_snapshot}</strong> •{" "}
            <span className="font-mono">{formatDateTimeId(detail.session.created_at)}</span>
            {detail.session.notes ? ` • ${detail.session.notes}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => void loadActiveSession()}
            className="h-10 px-3.5 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            className="h-10 px-3.5 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Unduh Excel
          </button>
          <button
            type="button"
            onClick={() => setCancelModalOpen(true)}
            className="h-10 px-3.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Batalkan
          </button>
          <button
            type="button"
            onClick={() => {
              setCommitError(null);
              setAdminPin("");
              setCommitModalOpen(true);
            }}
            className="h-10 px-4 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            Terapkan Hasil Opname
          </button>
        </div>
      </div>

      {/* Ringkasan Angka Opname */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 shadow-2xs">
          <div className="text-xs font-semibold text-zinc-600">Barang dihitung</div>
          <div className="text-xl font-extrabold font-mono tabular-nums text-zinc-900 mt-0.5">
            {items.length}{" "}
            <span className="text-xs font-sans font-normal text-zinc-500">produk</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 shadow-2xs">
          <div className="text-xs font-semibold text-zinc-600">Selisih lebih</div>
          <div className="text-xl font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
            +{surplusItems.length}{" "}
            <span className="text-xs font-sans font-normal text-zinc-500">produk</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 shadow-2xs">
          <div className="text-xs font-semibold text-zinc-600">Selisih kurang</div>
          <div className="text-xl font-extrabold font-mono tabular-nums text-rose-700 mt-0.5">
            -{deficitItems.length}{" "}
            <span className="text-xs font-sans font-normal text-zinc-500">produk</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-zinc-200 px-4 py-3 shadow-2xs">
          <div className="text-xs font-semibold text-zinc-600">Total selisih HPP</div>
          <div
            className={`text-xl font-extrabold font-mono tabular-nums mt-0.5 ${
              totalDiscrepancyCost < 0
                ? "text-rose-700"
                : totalDiscrepancyCost > 0
                  ? "text-emerald-700"
                  : "text-zinc-900"
            }`}
          >
            {formatRupiah(totalDiscrepancyCost)}
          </div>
        </div>
      </div>

      {/* Bilah Input Pindai / Cari Barang */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs p-4">
        <form
          onSubmit={handleScanFormSubmit}
          className="flex flex-col md:flex-row md:items-center gap-3"
        >
          {/* Toggle Mode */}
          <div className="inline-flex bg-zinc-100 p-1 rounded-xl border border-zinc-200 shrink-0">
            <button
              type="button"
              onClick={() => setScanMode("ADD")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                scanMode === "ADD"
                  ? "bg-action text-white shadow-xs"
                  : "text-zinc-700 hover:text-zinc-900"
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Tambah (+)
            </button>
            <button
              type="button"
              onClick={() => setScanMode("REPLACE")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                scanMode === "REPLACE"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-zinc-700 hover:text-zinc-900"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Set Jumlah Pasti
            </button>
          </div>

          {/* Input Scan / Cari Nama Produk */}
          <div className="flex-1 relative min-w-0">
            <Barcode className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(e) => {
                setScanInput(e.target.value);
                setScanDropdownOpen(true);
              }}
              onFocus={() => setScanDropdownOpen(true)}
              onBlur={() => setTimeout(() => setScanDropdownOpen(false), 120)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setScanHighlightIdx((prev) =>
                    scanMatches.length === 0
                      ? 0
                      : Math.min(prev + 1, scanMatches.length - 1),
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setScanHighlightIdx((prev) => Math.max(prev - 1, 0));
                } else if (e.key === "Escape") {
                  setScanDropdownOpen(false);
                }
              }}
              placeholder="Pindai barcode atau ketik nama / SKU barang..."
              autoComplete="off"
              className="w-full h-10 pl-10 pr-3.5 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 placeholder:text-ink-muted"
            />

            {scanDropdownOpen && scanMatches.length > 0 && (
              <div
                role="listbox"
                aria-label="Hasil pencarian produk opname"
                className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-zinc-200 rounded-xl shadow-lg max-h-64 overflow-y-auto py-1"
              >
                {scanMatches.map((prod, idx) => (
                  <button
                    key={prod.id}
                    type="button"
                    role="option"
                    aria-selected={idx === scanHighlightIdx}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setScanHighlightIdx(idx)}
                    onClick={() =>
                      void recordScanIdentifier(prod.barcode || prod.sku)
                    }
                    className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 cursor-pointer ${
                      idx === scanHighlightIdx
                        ? "bg-teal-50 text-teal-950"
                        : "hover:bg-zinc-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-900 truncate">
                        {prod.name}
                      </div>
                      <div className="text-xs font-mono text-ink-muted truncate">
                        {prod.sku}
                        {prod.barcode ? ` • ${prod.barcode}` : ""}
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-zinc-700 shrink-0 tabular-nums">
                      Sistem: {prod.stock} {prod.unit}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input Jumlah */}
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              inputMode="numeric"
              aria-label="Jumlah hitungan"
              value={scanQuantity}
              onChange={(e) =>
                setScanQuantity(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-20 h-10 px-2.5 text-center font-mono font-bold text-sm tabular-nums text-zinc-900 border border-zinc-300 rounded-xl focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              placeholder="Qty"
            />
            <button
              type="submit"
              disabled={scanning || !scanInput.trim()}
              className="h-10 px-5 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
            >
              {scanning ? "Mencatat..." : "Catat"}
            </button>
          </div>
        </form>
      </div>

      {/* Tabel Hasil Hitungan Opname */}
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setItemFilter("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                itemFilter === "ALL"
                  ? "bg-slate-900 text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              Semua ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setItemFilter("DISCREPANCY")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                itemFilter === "DISCREPANCY"
                  ? "bg-rose-700 text-white"
                  : "bg-rose-50 text-rose-800 hover:bg-rose-100"
              }`}
            >
              Ada Selisih ({surplusItems.length + deficitItems.length})
            </button>
            <button
              type="button"
              onClick={() => setItemFilter("MATCH")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                itemFilter === "MATCH"
                  ? "bg-emerald-700 text-white"
                  : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              Cocok ({matchItems.length})
            </button>
          </div>

          <div className="w-full sm:w-72 relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Saring daftar barang..."
              aria-label="Saring daftar barang opname"
              className="w-full h-9 pl-8 pr-3 text-xs text-zinc-900 bg-zinc-50/70 border border-zinc-300 rounded-lg focus:bg-white focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-600 sticky top-0 z-10">
              <tr>
                <th className="py-3 px-4">Produk</th>
                <th className="py-3 px-4 text-right">Stok sistem</th>
                <th className="py-3 px-4 text-center">Hitungan fisik</th>
                <th className="py-3 px-4 text-right">Selisih</th>
                <th className="py-3 px-4 text-right">Nilai selisih (HPP)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 px-6 text-center text-zinc-500">
                    {items.length === 0
                      ? "Belum ada barang yang dihitung. Pindai barcode atau ketik nama barang di atas untuk mulai menghitung."
                      : "Tidak ada barang yang cocok dengan filter saat ini."}
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isSurplus = item.discrepancy > 0;
                  const isDeficit = item.discrepancy < 0;
                  const isRecentlyCounted =
                    lastCountedProductId === item.product_id;

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isRecentlyCounted
                          ? "bg-teal-50/70"
                          : isDeficit
                            ? "bg-rose-50/35 hover:bg-rose-50/60"
                            : isSurplus
                              ? "bg-emerald-50/35 hover:bg-emerald-50/60"
                              : "hover:bg-zinc-50"
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="text-sm font-semibold text-zinc-900">
                          {item.product_name}
                        </div>
                        <div className="text-xs text-ink-muted font-mono">
                          {item.sku}
                          {item.barcode ? ` • ${item.barcode}` : ""}
                          <span className="font-sans">
                            {" "}
                            • {item.unit} • HPP {formatRupiah(item.cost_price_snapshot)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-700 tabular-nums">
                        {item.system_stock_snapshot}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <OpnameQtyCell
                          item={item}
                          onCommitQty={(id, count) =>
                            void handleUpdateItemQty(id, count)
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs ${
                            isDeficit
                              ? "bg-rose-100 text-rose-800"
                              : isSurplus
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {isSurplus ? `+${item.discrepancy}` : item.discrepancy}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                          isDeficit
                            ? "text-rose-700"
                            : isSurplus
                              ? "text-emerald-700"
                              : "text-zinc-500"
                        }`}
                      >
                        {formatRupiah(item.discrepancy_cost)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Konfirmasi Batalkan Sesi */}
      {cancelModalOpen && (
        <ModalDialog
          aria-label="Konfirmasi batal sesi opname"
          onDismiss={canceling ? undefined : () => setCancelModalOpen(false)}
        >
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-zinc-900">
                Batalkan Sesi Opname?
              </h3>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                aria-label="Tutup dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-sm text-zinc-700 leading-relaxed">
              Seluruh hitungan sementara di sesi{" "}
              <strong className="text-zinc-900">
                &ldquo;{detail.session.session_name}&rdquo;
              </strong>{" "}
              akan dihapus dan tidak ada stok produk yang diubah.
            </div>
            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                data-dialog-focus
                onClick={() => setCancelModalOpen(false)}
                disabled={canceling}
                className="h-10 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-700 cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCancelSession()}
                disabled={canceling}
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {canceling ? "Membatalkan..." : "Ya, Batalkan Sesi"}
              </button>
            </div>
          </div>
        </ModalDialog>
      )}

      {/* Modal Otorisasi PIN Admin untuk Menerapkan Hasil Opname */}
      {commitModalOpen && (
        <ModalDialog
          aria-label="Terapkan hasil stok opname"
          onDismiss={committing ? undefined : () => setCommitModalOpen(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <h3 className="text-base font-extrabold text-zinc-900 tracking-tight">
                  Terapkan Hasil Stok Opname
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCommitModalOpen(false)}
                aria-label="Tutup dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCommitSubmit(e)}>
              <div className="p-6 space-y-4">
                {commitError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{commitError}</span>
                  </div>
                )}

                <p className="text-sm text-zinc-700 leading-relaxed">
                  Selisih dari sesi{" "}
                  <strong className="text-zinc-900">
                    &ldquo;{detail.session.session_name}&rdquo;
                  </strong>{" "}
                  akan langsung memperbarui stok produk di katalog.
                </p>

                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Barang dihitung</span>
                    <strong className="font-mono text-zinc-900 tabular-nums">
                      {items.length} produk
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Selisih kurang</span>
                    <strong className="font-mono text-rose-700 tabular-nums">
                      {deficitItems.length} produk
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Selisih lebih</span>
                    <strong className="font-mono text-emerald-700 tabular-nums">
                      {surplusItems.length} produk
                    </strong>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-zinc-200">
                    <span className="font-bold text-zinc-800">
                      Total nilai selisih HPP
                    </span>
                    <strong className="font-mono font-bold text-zinc-900 tabular-nums">
                      {formatRupiah(totalDiscrepancyCost)}
                    </strong>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="opname-admin-pin"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 mb-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-zinc-500" />
                    PIN Admin (4–6 digit)
                  </label>
                  <input
                    id="opname-admin-pin"
                    type="password"
                    inputMode="numeric"
                    required
                    data-dialog-focus
                    maxLength={6}
                    value={adminPin}
                    onChange={(e) =>
                      setAdminPin(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="••••••"
                    className="w-full h-11 px-3.5 border border-zinc-300 rounded-xl font-mono text-center text-lg tracking-widest font-bold text-zinc-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCommitModalOpen(false)}
                  disabled={committing}
                  className="h-10 px-4 rounded-xl border border-zinc-300 bg-white text-xs font-bold text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={committing || !isValidAdminPin(adminPin)}
                  className="h-10 px-5 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed text-white text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
                >
                  {committing ? "Menerapkan..." : "Terapkan Stok"}
                </button>
              </div>
            </form>
          </div>
        </ModalDialog>
      )}
    </div>
  );
};
