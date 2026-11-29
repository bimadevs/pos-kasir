import React, { useEffect, useMemo, useRef, useState } from "react";
import { Barcode, Package, RefreshCw, Search, X } from "lucide-react";
import type { Product } from "../../types/domain";
import {
  filterProductsForStockSearch,
  findExactProductByCode,
} from "../../utils/stockAdjustment";

interface ProductStockPickerProps {
  products: readonly Product[];
  selectedProduct: Product | null;
  onSelect: (product: Product | null) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export const ProductStockPicker: React.FC<ProductStockPickerProps> = ({
  products,
  selectedProduct,
  onSelect,
  searchInputRef,
}) => {
  const internalInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = searchInputRef ?? internalInputRef;

  const [query, setQuery] = useState<string>("");
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightIndex, setHighlightIndex] = useState<number>(0);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const matches = useMemo(
    () => filterProductsForStockSearch(products, query, 12),
    [products, query],
  );

  useEffect(() => {
    setHighlightIndex(0);
  }, [query]);

  useEffect(() => {
    if (!dropdownOpen || matches.length === 0) return;
    itemRefs.current[highlightIndex]?.scrollIntoView({ block: "nearest" });
  }, [highlightIndex, dropdownOpen, matches.length]);

  const handleChoose = (product: Product) => {
    onSelect(product);
    setQuery("");
    setDropdownOpen(false);
  };

  const handleClearSelection = () => {
    onSelect(null);
    setQuery("");
    setDropdownOpen(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDropdownOpen(true);
      setHighlightIndex((prev) =>
        matches.length === 0 ? 0 : Math.min(prev + 1, matches.length - 1),
      );
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setDropdownOpen(true);
      setHighlightIndex((prev) => Math.max(prev - 1, 0));
      return;
    }
    if (e.key === "Escape") {
      setDropdownOpen(false);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const exact = findExactProductByCode(products, query);
      if (exact) {
        handleChoose(exact);
        return;
      }
      if (matches[highlightIndex]) {
        handleChoose(matches[highlightIndex]);
      }
    }
  };

  if (selectedProduct) {
    const stockTone =
      selectedProduct.stock === 0
        ? "text-rose-700"
        : selectedProduct.stock <= 5
          ? "text-amber-700"
          : "text-zinc-900";

    const statusBadge =
      selectedProduct.stock === 0
        ? {
            label: "Stok habis",
            className: "bg-rose-50 text-rose-800 border-rose-200",
          }
        : selectedProduct.stock <= 5
          ? {
              label: "Stok menipis",
              className: "bg-amber-50 text-amber-800 border-amber-200",
            }
          : {
              label: "Stok tersedia",
              className: "bg-emerald-50 text-emerald-800 border-emerald-200",
            };

    return (
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-zinc-700">
            Barang dipilih
          </span>
          <button
            type="button"
            onClick={handleClearSelection}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Ganti barang
          </button>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-bold text-zinc-900 truncate">
                {selectedProduct.name}
              </p>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted flex-wrap">
              <span className="font-mono">{selectedProduct.sku}</span>
              {selectedProduct.barcode && (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono">{selectedProduct.barcode}</span>
                </>
              )}
              <span aria-hidden="true">•</span>
              <span>{selectedProduct.category_name}</span>
            </div>
          </div>

          <div className="text-right shrink-0 pl-3 border-l border-zinc-200">
            <div className="text-xs text-zinc-600">Stok sistem</div>
            <div className={`text-xl font-extrabold font-mono tabular-nums leading-tight ${stockTone}`}>
              {selectedProduct.stock}{" "}
              <span className="text-xs font-sans font-semibold text-zinc-600">
                {selectedProduct.unit}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1.5">
        <label
          htmlFor="stock-product-search"
          className="text-xs font-semibold text-zinc-700"
        >
          Cari atau pindai barang
        </label>
        <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
          <Barcode className="w-3.5 h-3.5 text-teal-700" />
          Scanner USB aktif
        </span>
      </div>

      <div className="flex items-center gap-2 bg-white border border-zinc-300 rounded-xl px-3.5 h-11 shadow-2xs focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-500/20 transition-colors">
        <Search className="w-4 h-4 text-zinc-500 shrink-0" />
        <input
          id="stock-product-search"
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setDropdownOpen(true);
          }}
          onFocus={() => setDropdownOpen(true)}
          onBlur={() => {
            setTimeout(() => setDropdownOpen(false), 120);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Pindai barcode atau ketik nama / SKU barang..."
          autoComplete="off"
          className="flex-1 min-w-0 bg-transparent text-sm text-zinc-900 placeholder:text-ink-muted focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Bersihkan pencarian"
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {dropdownOpen && (
        <div
          role="listbox"
          aria-label="Daftar produk"
          className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-zinc-200 rounded-xl shadow-lg max-h-72 overflow-y-auto py-1"
        >
          {matches.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-zinc-600">
              <Package className="w-5 h-5 text-zinc-400 mx-auto mb-1.5" />
              Produk tidak ditemukan untuk &ldquo;{query}&rdquo;.
            </div>
          ) : (
            matches.map((prod, idx) => {
              const isHighlighted = idx === highlightIndex;
              const stockPill =
                prod.stock === 0
                  ? "bg-rose-50 text-rose-800 border-rose-200"
                  : prod.stock <= 5
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-zinc-100 text-zinc-700 border-zinc-200";

              return (
                <button
                  key={prod.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  onClick={() => handleChoose(prod)}
                  className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isHighlighted ? "bg-teal-50 text-teal-950" : "hover:bg-zinc-50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-zinc-900 truncate">
                      {prod.name}
                    </div>
                    <div className="text-xs text-ink-muted font-mono truncate">
                      {prod.sku}
                      {prod.barcode ? ` • ${prod.barcode}` : ""}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full border text-xs font-mono font-bold tabular-nums ${stockPill}`}
                  >
                    {prod.stock === 0
                      ? "Habis"
                      : `${prod.stock} ${prod.unit}`}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
