import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  PackagePlus,
  PackageX,
  Plus,
  SearchX,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import type { AdjustmentType, Product, UserRole } from "../../types/domain";
import { formatRupiah } from "../../utils/posCalculator";
import {
  ADJUSTMENT_META,
  ADJUSTMENT_TYPES,
  computeAdjustmentPreview,
  willRequireAdminApproval,
  type StockApprovalThresholds,
} from "../../utils/stockAdjustment";
import { ProductStockPicker } from "./ProductStockPicker";

interface QuickAdjustmentFormProps {
  products: readonly Product[];
  selectedProduct: Product | null;
  onSelectProduct: (product: Product | null) => void;
  adjustmentType: AdjustmentType;
  onChangeAdjustmentType: (type: AdjustmentType) => void;
  quantityInput: string;
  onChangeQuantityInput: (value: string) => void;
  note: string;
  onChangeNote: (value: string) => void;
  submitting: boolean;
  onSubmit: () => void;
  userRole: UserRole | undefined;
  canViewCostPrice: boolean;
  thresholds: StockApprovalThresholds;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  qtyInputRef: React.RefObject<HTMLInputElement | null>;
}

const ACTION_ICONS: Record<AdjustmentType, React.ReactNode> = {
  RESTOCK: <PackagePlus className="w-4 h-4 shrink-0" />,
  DAMAGE: <PackageX className="w-4 h-4 shrink-0" />,
  LOSS: <SearchX className="w-4 h-4 shrink-0" />,
  CORRECTION: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
};

const RESTOCK_PRESETS = [1, 6, 12, 24] as const;
const REDUCTION_PRESETS = [1, 2, 5] as const;

export const QuickAdjustmentForm: React.FC<QuickAdjustmentFormProps> = ({
  products,
  selectedProduct,
  onSelectProduct,
  adjustmentType,
  onChangeAdjustmentType,
  quantityInput,
  onChangeQuantityInput,
  note,
  onChangeNote,
  submitting,
  onSubmit,
  userRole,
  canViewCostPrice,
  thresholds,
  searchInputRef,
  qtyInputRef,
}) => {
  const meta = ADJUSTMENT_META[adjustmentType];
  const preview = computeAdjustmentPreview(
    selectedProduct,
    adjustmentType,
    quantityInput,
  );
  const needsApproval = willRequireAdminApproval(userRole, preview, thresholds);

  const currentNumeric = /^\d+$/.test(quantityInput.trim())
    ? parseInt(quantityInput.trim(), 10)
    : 0;

  const minAllowed = adjustmentType === "CORRECTION" ? 0 : 1;

  const handleStep = (delta: number) => {
    const next = Math.max(minAllowed, currentNumeric + delta);
    onChangeQuantityInput(String(next));
  };

  const handleAddPreset = (amount: number) => {
    const base = /^\d+$/.test(quantityInput.trim())
      ? parseInt(quantityInput.trim(), 10)
      : 0;
    onChangeQuantityInput(String(base + amount));
    qtyInputRef.current?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !preview.isValid || !note.trim() || submitting) {
      return;
    }
    onSubmit();
  };

  const previewToneClass = !selectedProduct
    ? "bg-zinc-50 border-zinc-200 text-zinc-700"
    : preview.errorMessage
      ? "bg-rose-50 border-rose-300 text-rose-950"
      : preview.signedDelta > 0
        ? "bg-emerald-50 border-emerald-300 text-emerald-950"
        : preview.signedDelta < 0
          ? "bg-rose-50/75 border-rose-200 text-rose-950"
          : "bg-zinc-50 border-zinc-200 text-zinc-700";

  const deltaPillClass =
    preview.signedDelta > 0
      ? "bg-emerald-100 text-emerald-900 border-emerald-300"
      : preview.signedDelta < 0
        ? "bg-rose-100 text-rose-900 border-rose-300"
        : "bg-zinc-200 text-zinc-700 border-zinc-300";

  const isNegativeAction =
    !needsApproval &&
    (adjustmentType === "DAMAGE" || adjustmentType === "LOSS");

  let submitLabel = `Simpan ${meta.label}`;
  if (submitting) {
    submitLabel = "Menyimpan perubahan...";
  } else if (needsApproval) {
    submitLabel = "Ajukan Persetujuan Admin";
  } else if (selectedProduct && preview.isValid) {
    if (adjustmentType === "CORRECTION") {
      submitLabel = `Simpan Stok Fisik (${preview.stockBefore} → ${preview.stockAfter})`;
    } else {
      const sign = preview.signedDelta > 0 ? `+${preview.signedDelta}` : `${preview.signedDelta}`;
      submitLabel = `Simpan ${meta.label} (${sign})`;
    }
  }

  const canSubmit =
    Boolean(selectedProduct) &&
    preview.isValid &&
    note.trim().length > 0 &&
    !submitting;

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs p-5">
      <form onSubmit={handleFormSubmit} className="space-y-5">
        {/* Pemilihan barang */}
        <ProductStockPicker
          products={products}
          selectedProduct={selectedProduct}
          onSelect={onSelectProduct}
          searchInputRef={searchInputRef}
        />

        {/* Pilihan keperluan penyesuaian (4 kartu 1-klik) */}
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-zinc-700">
            Keperluan penyesuaian
          </legend>
          <div className="grid grid-cols-2 gap-2.5">
            {ADJUSTMENT_TYPES.map((typeKey) => {
              const item = ADJUSTMENT_META[typeKey];
              const isActive = adjustmentType === typeKey;

              let activeStyle =
                "bg-teal-50 border-teal-700 text-teal-950 ring-1 ring-teal-700/20";
              if (item.tone === "positive") {
                activeStyle =
                  "bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600/20";
              } else if (item.tone === "negative") {
                activeStyle =
                  "bg-rose-50 border-rose-600 text-rose-950 ring-1 ring-rose-600/20";
              }

              const iconTone = isActive
                ? item.tone === "positive"
                  ? "text-emerald-700"
                  : item.tone === "negative"
                    ? "text-rose-700"
                    : "text-teal-700"
                : "text-zinc-500";

              return (
                <button
                  key={typeKey}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChangeAdjustmentType(typeKey)}
                  className={`p-3 rounded-xl border text-left transition-colors duration-150 cursor-pointer active:scale-[0.99] ${
                    isActive
                      ? activeStyle
                      : "bg-white border-zinc-200 text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${isActive ? "" : "text-zinc-900"}`}>
                      <span className={iconTone}>{ACTION_ICONS[typeKey]}</span>
                      {item.label}
                    </span>
                    <span
                      className={`font-mono text-xs font-extrabold px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? item.tone === "positive"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.tone === "negative"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-teal-100 text-teal-800"
                          : "bg-zinc-100 text-zinc-600"
                      }`}
                    >
                      {item.signLabel}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-1 leading-snug">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Jumlah & tombol cepat */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="stock-qty-input"
              className="text-xs font-semibold text-zinc-700"
            >
              {meta.quantityLabel}
              {selectedProduct ? ` (${selectedProduct.unit})` : ""}
            </label>
            {selectedProduct && adjustmentType === "CORRECTION" && (
              <span className="text-xs text-ink-muted">
                Sistem mencatat{" "}
                <strong className="font-mono text-zinc-800">
                  {selectedProduct.stock}
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!selectedProduct || currentNumeric <= minAllowed}
              onClick={() => handleStep(-1)}
              aria-label="Kurangi 1"
              className="w-11 h-11 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 text-zinc-800 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="relative flex-1">
              <input
                id="stock-qty-input"
                ref={qtyInputRef}
                type="text"
                inputMode="numeric"
                disabled={!selectedProduct}
                value={quantityInput}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/[^\d]/g, "");
                  onChangeQuantityInput(digitsOnly);
                }}
                placeholder={adjustmentType === "CORRECTION" ? "0" : "1"}
                className="w-full h-11 px-4 pr-16 text-center font-mono font-extrabold text-lg tabular-nums text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 disabled:bg-zinc-100 disabled:text-zinc-500 transition-colors"
              />
              {selectedProduct && (
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500">
                  {selectedProduct.unit}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedProduct}
              onClick={() => handleStep(1)}
              aria-label="Tambah 1"
              className="w-11 h-11 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 text-zinc-800 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {selectedProduct && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {adjustmentType === "RESTOCK" &&
                RESTOCK_PRESETS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleAddPreset(val)}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-mono font-semibold text-zinc-700 cursor-pointer transition-colors"
                  >
                    +{val}
                  </button>
                ))}

              {(adjustmentType === "DAMAGE" || adjustmentType === "LOSS") && (
                <>
                  {REDUCTION_PRESETS.filter(
                    (val) => val <= selectedProduct.stock,
                  ).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onChangeQuantityInput(String(val))}
                      className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-mono font-semibold text-zinc-700 cursor-pointer transition-colors"
                    >
                      {val}
                    </button>
                  ))}
                  {selectedProduct.stock > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeQuantityInput(String(selectedProduct.stock))
                      }
                      className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 cursor-pointer transition-colors"
                    >
                      Semua ({selectedProduct.stock})
                    </button>
                  )}
                </>
              )}

              {adjustmentType === "CORRECTION" && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeQuantityInput("0")}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 cursor-pointer transition-colors"
                  >
                    Rak kosong (0)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeQuantityInput(String(selectedProduct.stock))
                    }
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 cursor-pointer transition-colors"
                  >
                    Reset ke stok sistem ({selectedProduct.stock})
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Catatan / alasan cepat */}
        <div className="space-y-2">
          <label
            htmlFor="stock-note-input"
            className="block text-xs font-semibold text-zinc-700"
          >
            Catatan alasan
          </label>
          <input
            id="stock-note-input"
            type="text"
            required
            disabled={!selectedProduct}
            value={note}
            onChange={(e) => onChangeNote(e.target.value)}
            placeholder={meta.notePlaceholder}
            className="w-full h-10 px-3.5 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs placeholder:text-ink-muted focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 disabled:bg-zinc-100 disabled:text-zinc-500 transition-colors"
          />
          <div className="flex items-center gap-1.5 flex-wrap">
            {meta.quickReasons.map((reason) => {
              const isSelectedReason = note.trim() === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  disabled={!selectedProduct}
                  onClick={() => onChangeNote(reason)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelectedReason
                      ? "bg-teal-50 border-teal-600 text-teal-900"
                      : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300"
                  }`}
                >
                  {reason}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pratinjau dampak stok */}
        <div className={`rounded-xl border p-4 transition-colors ${previewToneClass}`}>
          {!selectedProduct ? (
            <p className="text-xs text-zinc-600 text-center py-1">
              Pilih atau pindai barang terlebih dahulu untuk melihat pratinjau perubahan stok.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-zinc-600">Stok saat ini</div>
                  <div className="text-lg font-extrabold font-mono tabular-nums text-zinc-900">
                    {preview.stockBefore}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-md border font-mono font-bold text-xs tabular-nums ${deltaPillClass}`}
                  >
                    {preview.signedDelta > 0
                      ? `+${preview.signedDelta}`
                      : preview.signedDelta}
                  </span>
                  <ArrowRight className="w-4 h-4 text-zinc-500" />
                </div>

                <div className="text-right">
                  <div className="text-xs text-zinc-600">Stok akhir</div>
                  <div
                    className={`text-2xl font-extrabold font-mono tabular-nums leading-tight ${
                      preview.stockAfter < 0
                        ? "text-rose-700"
                        : preview.signedDelta > 0
                          ? "text-emerald-800"
                          : preview.signedDelta < 0
                            ? "text-rose-700"
                            : "text-zinc-900"
                    }`}
                  >
                    {preview.stockAfter}
                  </div>
                </div>
              </div>

              {preview.errorMessage && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800 pt-2 border-t border-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{preview.errorMessage}</span>
                </div>
              )}

              {!preview.errorMessage &&
                canViewCostPrice &&
                preview.signedDelta !== 0 && (
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-black/10">
                    <span className="text-zinc-700">Estimasi nilai HPP</span>
                    <span className="font-mono font-bold tabular-nums text-zinc-900">
                      {formatRupiah(preview.estimatedCostValue)}
                    </span>
                  </div>
                )}
            </div>
          )}
        </div>

        {/* Peringatan awal bila petugas stok melewati ambang batas persetujuan */}
        {needsApproval && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-950">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Perubahan ini mencapai batas persetujuan toko (≥{" "}
              <strong className="font-mono">
                {formatRupiah(thresholds.amountThreshold)}
              </strong>{" "}
              atau ≥{" "}
              <strong className="font-mono">
                {thresholds.percentThreshold}%
              </strong>
              ). Data akan dikirim ke antrean persetujuan Admin sebelum stok berubah.
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className={`w-full h-11 rounded-xl text-sm font-bold shadow-xs transition-colors cursor-pointer active:scale-[0.98] disabled:bg-zinc-200 disabled:text-zinc-500 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 ${
            isNegativeAction
              ? "bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white"
              : "bg-action hover:bg-action-hover active:bg-action-pressed text-white"
          }`}
        >
          {submitLabel}
        </button>
      </form>
    </div>
  );
};
