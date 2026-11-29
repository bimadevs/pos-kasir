import React, { useMemo, useState } from "react";
import {
  Barcode,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { AdjustmentType, Product } from "../../types/domain";
import {
  extractProductCategories,
  filterAndSortStockCatalog,
  findExactProductByCode,
  paginateItems,
  type StockSortOption,
  type StockStatusFilter,
} from "../../utils/stockAdjustment";

interface StockCatalogTableProps {
  products: readonly Product[];
  loading: boolean;
  recentlyUpdatedProductId: string | null;
  onOpenAdjust: (product: Product, initialType: AdjustmentType) => void;
}

const PAGE_SIZE = 25;

export const StockCatalogTable: React.FC<StockCatalogTableProps> = ({
  products,
  loading,
  recentlyUpdatedProductId,
  onOpenAdjust,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [sortOption, setSortOption] = useState<StockSortOption>("NAME_ASC");
  const [currentPage, setCurrentPage] = useState<number>(1);

  const categories = useMemo(
    () => extractProductCategories(products),
    [products],
  );

  const counts = useMemo(() => {
    let outCount = 0;
    let lowCount = 0;
    for (const p of products) {
      if (p.stock <= 0) outCount += 1;
      else if (p.stock <= 5) lowCount += 1;
    }
    return {
      all: products.length,
      out: outCount,
      low: lowCount,
    };
  }, [products]);

  const filteredProducts = useMemo(
    () =>
      filterAndSortStockCatalog(products, {
        query: searchQuery,
        status: statusFilter,
        category: categoryFilter,
        sort: sortOption,
      }),
    [products, searchQuery, statusFilter, categoryFilter, sortOption],
  );

  const pagination = useMemo(
    () => paginateItems(filteredProducts, currentPage, PAGE_SIZE),
    [filteredProducts, currentPage],
  );

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    statusFilter !== "ALL" ||
    categoryFilter !== "ALL";

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    e.preventDefault();

    const exact = findExactProductByCode(products, trimmed);
    if (exact) {
      onOpenAdjust(exact, "RESTOCK");
      return;
    }
    if (filteredProducts.length === 1) {
      onOpenAdjust(filteredProducts[0], "RESTOCK");
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
    setCurrentPage(1);
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden flex flex-col">
      {/* Toolbar Ringkas */}
      <div className="px-5 py-4 border-b border-zinc-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Input Cari / Scan Barcode */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Pindai barcode atau cari nama / SKU barang..."
              aria-label="Cari produk untuk penyesuaian stok"
              className="w-full h-11 pl-10 pr-9 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs placeholder:text-ink-muted focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                aria-label="Bersihkan pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Chip Status Stok */}
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setCurrentPage(1);
              }}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                statusFilter === "ALL"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              Semua
              <span className="font-mono tabular-nums opacity-80">
                {counts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter("OUT");
                setCurrentPage(1);
              }}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                statusFilter === "OUT"
                  ? "bg-rose-700 text-white shadow-xs"
                  : "bg-rose-50 text-rose-800 border border-rose-200/80 hover:bg-rose-100"
              }`}
            >
              Stok Habis
              <span className="font-mono tabular-nums">{counts.out}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter("LOW");
                setCurrentPage(1);
              }}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                statusFilter === "LOW"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-amber-50 text-amber-900 border border-amber-200/80 hover:bg-amber-100"
              }`}
            >
              Menipis (≤5)
              <span className="font-mono tabular-nums">{counts.low}</span>
            </button>
          </div>
        </div>

        {/* Filter Kategori, Urutan & Petunjuk Scanner */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600">
              <span>Kategori</span>
              <span className="relative inline-flex items-center">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-9 appearance-none pl-3 pr-8 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 leading-normal focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 cursor-pointer"
                >
                  <option value="ALL">Semua kategori</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-zinc-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                />
              </span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600">
              <span>Urutkan</span>
              <span className="relative inline-flex items-center">
                <select
                  value={sortOption}
                  onChange={(e) => {
                    setSortOption(e.target.value as StockSortOption);
                    setCurrentPage(1);
                  }}
                  className="h-9 appearance-none pl-3 pr-8 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 leading-normal focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 cursor-pointer"
                >
                  <option value="NAME_ASC">Nama A–Z</option>
                  <option value="STOCK_ASC">Stok tersedikit</option>
                  <option value="STOCK_DESC">Stok terbanyak</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-zinc-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                />
              </span>
            </label>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 px-3 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 cursor-pointer transition-colors"
              >
                Reset filter
              </button>
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Barcode className="w-4 h-4 text-teal-700 shrink-0" />
            Scanner USB aktif — pindai barang kapan saja untuk langsung ubah stok
          </span>
        </div>
      </div>

      {/* Tabel Daftar Barang */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-600">
            <tr>
              <th className="py-3 px-5">Produk</th>
              <th className="py-3 px-4">Kategori</th>
              <th className="py-3 px-4 text-right">Stok saat ini</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={5} className="py-4 px-5">
                    <div className="h-5 bg-zinc-100 rounded-md w-full animate-pulse" />
                  </td>
                </tr>
              ))
            ) : pagination.pageItems.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-16 px-6 text-center">
                  <Package className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" />
                  <p className="text-sm font-bold text-zinc-800">
                    {hasActiveFilter
                      ? "Barang tidak ditemukan"
                      : "Belum ada produk aktif di katalog"}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    {hasActiveFilter
                      ? "Coba ubah kata kunci pencarian atau reset filter yang aktif."
                      : "Tambahkan produk di menu Katalog Produk terlebih dahulu."}
                  </p>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3.5 h-9 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-700 cursor-pointer"
                    >
                      Tampilkan semua barang
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              pagination.pageItems.map((prod) => {
                const isOut = prod.stock <= 0;
                const isLow = prod.stock > 0 && prod.stock <= 5;
                const isJustUpdated = recentlyUpdatedProductId === prod.id;

                const statusBadge = isOut
                  ? {
                      label: "Habis",
                      className: "bg-rose-50 text-rose-800 border-rose-200/80",
                    }
                  : isLow
                    ? {
                        label: "Menipis",
                        className:
                          "bg-amber-50 text-amber-900 border-amber-200/80",
                      }
                    : {
                        label: "Tersedia",
                        className:
                          "bg-emerald-50 text-emerald-800 border-emerald-200/80",
                      };

                return (
                  <tr
                    key={prod.id}
                    className={`transition-colors ${
                      isJustUpdated
                        ? "bg-emerald-50/70"
                        : "hover:bg-zinc-50/80"
                    }`}
                  >
                    <td className="py-3.5 px-5">
                      <div className="text-sm font-semibold text-zinc-900">
                        {prod.name}
                      </div>
                      <div className="text-xs font-mono text-ink-muted mt-0.5">
                        {prod.sku}
                        {prod.barcode ? ` • ${prod.barcode}` : ""}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-xs font-medium text-zinc-600 whitespace-nowrap">
                      {prod.category_name}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`text-base font-extrabold font-mono tabular-nums ${
                          isOut
                            ? "text-rose-700"
                            : isLow
                              ? "text-amber-700"
                              : "text-zinc-900"
                        }`}
                      >
                        {prod.stock}
                      </span>{" "}
                      <span className="text-xs text-zinc-500 font-medium">
                        {prod.unit}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                    </td>

                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenAdjust(prod, "RESTOCK")}
                          className="h-9 px-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 active:bg-emerald-200/70 border border-emerald-200 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Masuk
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAdjust(prod, "CORRECTION")}
                          className="h-9 px-3.5 rounded-xl bg-white hover:bg-zinc-50 active:bg-zinc-100 border border-zinc-300 text-zinc-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-600" />
                          Ubah
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {filteredProducts.length > 0 && (
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-between gap-3 flex-wrap text-xs">
          <div className="text-zinc-600">
            Menampilkan{" "}
            <strong className="font-mono text-zinc-900 tabular-nums">
              {pagination.startIndex}–{pagination.endIndex}
            </strong>{" "}
            dari{" "}
            <strong className="font-mono text-zinc-900 tabular-nums">
              {filteredProducts.length}
            </strong>{" "}
            barang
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
