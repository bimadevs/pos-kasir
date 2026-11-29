import React, { useMemo, useState } from "react";
import { ClipboardList, Filter, Search, X } from "lucide-react";
import type {
  AdjustmentType,
  Product,
  StockAdjustment,
} from "../../types/domain";
import { formatDateTimeId } from "../../utils/posCalculator";
import {
  ADJUSTMENT_META,
  ADJUSTMENT_TYPES,
  filterStockAdjustments,
} from "../../utils/stockAdjustment";

interface AdjustmentHistoryPanelProps {
  adjustments: readonly StockAdjustment[];
  loading: boolean;
  selectedProduct: Product | null;
  onSelectProductById: (productId: string) => void;
}

const BADGE_TONES: Record<AdjustmentType, string> = {
  RESTOCK: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  DAMAGE: "bg-rose-50 text-rose-800 border-rose-200/80",
  LOSS: "bg-rose-50 text-rose-800 border-rose-200/80",
  CORRECTION: "bg-teal-50 text-teal-800 border-teal-200/80",
};

export const AdjustmentHistoryPanel: React.FC<AdjustmentHistoryPanelProps> = ({
  adjustments,
  loading,
  selectedProduct,
  onSelectProductById,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<AdjustmentType | "ALL">("ALL");
  const [onlySelectedProduct, setOnlySelectedProduct] = useState<boolean>(false);

  const effectiveProductFilter =
    onlySelectedProduct && selectedProduct ? selectedProduct.id : null;

  const filteredAdjustments = useMemo(
    () =>
      filterStockAdjustments(adjustments, {
        query: searchQuery,
        type: typeFilter,
        productId: effectiveProductFilter,
      }),
    [adjustments, searchQuery, typeFilter, effectiveProductFilter],
  );

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    typeFilter !== "ALL" ||
    effectiveProductFilter !== null;

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden flex flex-col">
      {/* Header & Filter Toolbar */}
      <div className="px-5 py-4 border-b border-zinc-200 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-zinc-700 shrink-0" />
            <h2 className="text-sm font-bold text-zinc-900">
              Riwayat Perubahan Stok
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-xs font-mono font-bold text-zinc-700 tabular-nums">
              {filteredAdjustments.length}
            </span>
          </div>

          {selectedProduct && (
            <button
              type="button"
              aria-pressed={onlySelectedProduct}
              onClick={() => setOnlySelectedProduct((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                onlySelectedProduct
                  ? "bg-teal-50 border-teal-600 text-teal-900"
                  : "bg-white border-zinc-300 text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Khusus barang terpilih
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk, SKU, catatan, atau petugas..."
              aria-label="Cari riwayat perubahan stok"
              className="w-full h-9 pl-9 pr-8 text-xs text-zinc-900 bg-zinc-50/70 border border-zinc-300 rounded-lg placeholder:text-ink-muted focus:bg-white focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Hapus kata kunci riwayat"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setTypeFilter("ALL")}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                typeFilter === "ALL"
                  ? "bg-slate-900 text-white"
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
                  onClick={() => setTypeFilter(typeKey)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-slate-900 text-white"
                      : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                  }`}
                >
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tabel Riwayat */}
      <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-600 sticky top-0 z-10">
            <tr>
              <th className="py-3 px-4">Waktu</th>
              <th className="py-3 px-4">Produk</th>
              <th className="py-3 px-4">Jenis</th>
              <th className="py-3 px-4 text-right">Perubahan</th>
              <th className="py-3 px-4 text-right">Stok</th>
              <th className="py-3 px-4">Catatan &amp; Petugas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-xs">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={6} className="py-3.5 px-4">
                    <div className="h-4 bg-zinc-100 rounded-md w-full animate-pulse" />
                  </td>
                </tr>
              ))
            ) : filteredAdjustments.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-14 px-6 text-center">
                  <p className="text-sm font-semibold text-zinc-700">
                    {hasActiveFilter
                      ? "Tidak ada riwayat yang cocok dengan filter."
                      : "Belum ada riwayat perubahan stok."}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    {hasActiveFilter
                      ? "Coba ubah kata kunci pencarian atau pilih filter Semua."
                      : "Setiap barang masuk, rusak, hilang, atau koreksi stok akan tercatat otomatis di sini."}
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setTypeFilter("ALL");
                        setOnlySelectedProduct(false);
                      }}
                      className="mt-3 px-3.5 py-1.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer"
                    >
                      Reset filter
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filteredAdjustments.map((adj) => {
                const isSelectedRow = selectedProduct?.id === adj.product_id;
                const meta = ADJUSTMENT_META[adj.adjustment_type];
                return (
                  <tr
                    key={adj.id}
                    onClick={() => onSelectProductById(adj.product_id)}
                    title="Klik untuk memilih produk ini di formulir"
                    className={`transition-colors cursor-pointer ${
                      isSelectedRow
                        ? "bg-teal-50/70 hover:bg-teal-50"
                        : "hover:bg-zinc-50"
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-zinc-600 whitespace-nowrap tabular-nums">
                      {formatDateTimeId(adj.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-zinc-900">
                        {adj.product_name}
                      </div>
                      <div className="font-mono text-xs text-ink-muted">
                        {adj.product_sku}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_TONES[adj.adjustment_type]}`}
                      >
                        {meta.shortLabel}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        adj.quantity_delta >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {adj.quantity_delta >= 0
                        ? `+${adj.quantity_delta}`
                        : adj.quantity_delta}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap text-zinc-800">
                      <span className="text-ink-muted">{adj.stock_before} → </span>
                      <strong className="font-bold text-zinc-900">
                        {adj.stock_after}
                      </strong>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-zinc-800 font-medium">
                        {adj.note || "-"}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {adj.user_name} • {adj.terminal_name}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredAdjustments.length > 0 && (
        <div className="px-5 py-2.5 border-t border-zinc-100 bg-zinc-50/60 text-xs text-zinc-500">
          Klik baris mana saja untuk langsung memilih barang tersebut di formulir sebelah kiri.
        </div>
      )}
    </div>
  );
};
