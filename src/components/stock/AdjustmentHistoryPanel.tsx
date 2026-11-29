import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { AdjustmentType, StockAdjustment } from "../../types/domain";
import { formatDateTimeId } from "../../utils/posCalculator";
import {
  ADJUSTMENT_META,
  ADJUSTMENT_TYPES,
  filterStockAdjustments,
  paginateItems,
} from "../../utils/stockAdjustment";

interface AdjustmentHistoryPanelProps {
  adjustments: readonly StockAdjustment[];
  loading: boolean;
  onAdjustProductById: (productId: string) => void;
}

const PAGE_SIZE = 25;

const BADGE_TONES: Record<AdjustmentType, string> = {
  RESTOCK: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  DAMAGE: "bg-rose-50 text-rose-800 border-rose-200/80",
  LOSS: "bg-rose-50 text-rose-800 border-rose-200/80",
  CORRECTION: "bg-teal-50 text-teal-800 border-teal-200/80",
};

export const AdjustmentHistoryPanel: React.FC<AdjustmentHistoryPanelProps> = ({
  adjustments,
  loading,
  onAdjustProductById,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<AdjustmentType | "ALL">("ALL");
  const [currentPage, setCurrentPage] = useState<number>(1);

  const filteredAdjustments = useMemo(
    () =>
      filterStockAdjustments(adjustments, {
        query: searchQuery,
        type: typeFilter,
        productId: null,
      }),
    [adjustments, searchQuery, typeFilter],
  );

  const pagination = useMemo(
    () => paginateItems(filteredAdjustments, currentPage, PAGE_SIZE),
    [filteredAdjustments, currentPage],
  );

  const hasActiveFilter =
    searchQuery.trim().length > 0 || typeFilter !== "ALL";

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden flex flex-col">
      {/* Header & Filter Toolbar */}
      <div className="px-5 py-4 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0 max-w-xl">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Cari nama produk, SKU, catatan, atau nama petugas..."
            aria-label="Cari riwayat perubahan stok"
            className="w-full h-10 pl-10 pr-9 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs placeholder:text-ink-muted focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCurrentPage(1);
              }}
              aria-label="Hapus pencarian riwayat"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => {
              setTypeFilter("ALL");
              setCurrentPage(1);
            }}
            className={`h-9 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              typeFilter === "ALL"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
            }`}
          >
            Semua
          </button>
          {ADJUSTMENT_TYPES.map((typeKey) => {
            const meta = ADJUSTMENT_META[typeKey];
            const isActive = typeFilter === typeKey;
            return (
              <button
                key={typeKey}
                type="button"
                onClick={() => {
                  setTypeFilter(typeKey);
                  setCurrentPage(1);
                }}
                className={`h-9 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isActive
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                }`}
              >
                {meta.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabel Riwayat Penuh Lebar */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-600">
            <tr>
              <th className="py-3 px-5">Waktu</th>
              <th className="py-3 px-4">Produk</th>
              <th className="py-3 px-4">Jenis</th>
              <th className="py-3 px-4 text-right">Perubahan</th>
              <th className="py-3 px-4 text-right">Stok</th>
              <th className="py-3 px-4">Catatan &amp; Petugas</th>
              <th className="py-3 px-5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-xs">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={7} className="py-4 px-5">
                    <div className="h-4 bg-zinc-100 rounded-md w-full animate-pulse" />
                  </td>
                </tr>
              ))
            ) : pagination.pageItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-16 px-6 text-center">
                  <ClipboardList className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" />
                  <p className="text-sm font-bold text-zinc-800">
                    {hasActiveFilter
                      ? "Tidak ada riwayat yang cocok"
                      : "Belum ada riwayat perubahan stok"}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    {hasActiveFilter
                      ? "Coba ubah kata kunci atau pilih filter Semua."
                      : "Setiap barang masuk, rusak, hilang, atau koreksi stok akan tercatat otomatis di sini."}
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setTypeFilter("ALL");
                        setCurrentPage(1);
                      }}
                      className="mt-3.5 h-9 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-700 cursor-pointer"
                    >
                      Reset filter
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pagination.pageItems.map((adj) => {
                const meta = ADJUSTMENT_META[adj.adjustment_type];
                return (
                  <tr
                    key={adj.id}
                    className="hover:bg-zinc-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono text-zinc-600 whitespace-nowrap tabular-nums">
                      {formatDateTimeId(adj.created_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm font-semibold text-zinc-900">
                        {adj.product_name}
                      </div>
                      <div className="font-mono text-xs text-ink-muted">
                        {adj.product_sku}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_TONES[adj.adjustment_type]}`}
                      >
                        {meta.shortLabel}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono text-sm font-bold tabular-nums whitespace-nowrap ${
                        adj.quantity_delta >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {adj.quantity_delta >= 0
                        ? `+${adj.quantity_delta}`
                        : adj.quantity_delta}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-zinc-800">
                      <span className="text-ink-muted">
                        {adj.stock_before} →{" "}
                      </span>
                      <strong className="font-bold text-zinc-900">
                        {adj.stock_after}
                      </strong>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-zinc-800 font-medium">
                        {adj.note || "-"}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {adj.user_name} • {adj.terminal_name}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onAdjustProductById(adj.product_id)}
                        className="h-8 px-3 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-500" />
                        Ubah lagi
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {filteredAdjustments.length > 0 && (
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-between gap-3 flex-wrap text-xs">
          <div className="text-zinc-600">
            Menampilkan{" "}
            <strong className="font-mono text-zinc-900 tabular-nums">
              {pagination.startIndex}–{pagination.endIndex}
            </strong>{" "}
            dari{" "}
            <strong className="font-mono text-zinc-900 tabular-nums">
              {filteredAdjustments.length}
            </strong>{" "}
            riwayat
          </div>

          {pagination.totalPages > 1 && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Sebelumnya
              </button>
              <span className="px-2.5 font-mono font-bold text-zinc-800 tabular-nums">
                {pagination.safePage} / {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={pagination.safePage >= pagination.totalPages}
                onClick={() =>
                  setCurrentPage((p) =>
                    Math.min(pagination.totalPages, p + 1),
                  )
                }
                className="h-8 px-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Berikutnya
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
