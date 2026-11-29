import React, { useEffect, useRef, useState } from "react";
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
  X,
} from "lucide-react";
import { ipc } from "../../services/ipc";
import type {
  AdjustmentType,
  Product,
  StockAdjustmentResult,
  UserRole,
} from "../../types/domain";
import { formatRupiah } from "../../utils/posCalculator";
import { playErrorBeep, playScanSuccessBeep } from "../../utils/sound";
import {
  ADJUSTMENT_META,
  ADJUSTMENT_TYPES,
  computeAdjustmentPreview,
  isNoteRequiredForType,
  resolveSubmissionNote,
  willRequireAdminApproval,
  type StockApprovalThresholds,
} from "../../utils/stockAdjustment";
import { ModalDialog } from "../layout/ModalDialog";

interface StockAdjustDrawerProps {
  product: Product | null;
  initialType: AdjustmentType;
  userRole: UserRole | undefined;
  canViewCostPrice: boolean;
  thresholds: StockApprovalThresholds;
  onClose: () => void;
  onSaved: (outcome: {
    type: "success" | "warning";
    message: string;
    productId: string;
  }) => void;
}

const ACTION_ICONS: Record<AdjustmentType, React.ReactNode> = {
  RESTOCK: <PackagePlus className="w-4 h-4 shrink-0" />,
  DAMAGE: <PackageX className="w-4 h-4 shrink-0" />,
  LOSS: <SearchX className="w-4 h-4 shrink-0" />,
  CORRECTION: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
};

const RESTOCK_PRESETS = [1, 6, 12, 24] as const;
const REDUCTION_PRESETS = [1, 2, 5] as const;

export const StockAdjustDrawer: React.FC<StockAdjustDrawerProps> = ({
  product,
  initialType,
  userRole,
  canViewCostPrice,
  thresholds,
  onClose,
  onSaved,
}) => {
  const [adjustmentType, setAdjustmentType] =
    useState<AdjustmentType>(initialType);
  const [quantityInput, setQuantityInput] = useState<string>("1");
  const [note, setNote] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!product) return;
    setAdjustmentType(initialType);
    setQuantityInput(initialType === "CORRECTION" ? String(product.stock) : "1");
    setNote("");
    setSubmitError(null);
    requestAnimationFrame(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    });
  }, [product, initialType]);

  if (!product) {
    return null;
  }

  const meta = ADJUSTMENT_META[adjustmentType];
  const noteRequired = isNoteRequiredForType(adjustmentType);
  const preview = computeAdjustmentPreview(product, adjustmentType, quantityInput);
  const needsApproval = willRequireAdminApproval(userRole, preview, thresholds);

  const currentNumeric = /^\d+$/.test(quantityInput.trim())
    ? parseInt(quantityInput.trim(), 10)
    : 0;
  const minAllowed = adjustmentType === "CORRECTION" ? 0 : 1;

  const handleSelectType = (nextType: AdjustmentType) => {
    setAdjustmentType(nextType);
    setSubmitError(null);
    setNote("");
    setQuantityInput(nextType === "CORRECTION" ? String(product.stock) : "1");
    requestAnimationFrame(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    });
  };

  const handleStep = (delta: number) => {
    const next = Math.max(minAllowed, currentNumeric + delta);
    setQuantityInput(String(next));
  };

  const handleAddPreset = (amount: number) => {
    const base = /^\d+$/.test(quantityInput.trim())
      ? parseInt(quantityInput.trim(), 10)
      : 0;
    setQuantityInput(String(base + amount));
    qtyInputRef.current?.focus();
  };

  const canSubmit =
    preview.isValid &&
    (!noteRequired || note.trim().length > 0) &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const finalNote = resolveSubmissionNote(adjustmentType, note);
      const res: StockAdjustmentResult = await ipc.createStockAdjustment({
        product_id: product.id,
        adjustment_type: adjustmentType,
        quantity: preview.requestQuantity,
        note: finalNote,
      });

      if (res.outcome_type === "PendingApproval") {
        const deltaLabel =
          preview.signedDelta > 0
            ? `+${preview.signedDelta}`
            : String(preview.signedDelta);
        onSaved({
          type: "warning",
          productId: product.id,
          message: `Pengajuan ${meta.label.toLowerCase()} "${product.name}" (${deltaLabel} ${product.unit}) masuk ke tab Menunggu Persetujuan.`,
        });
      } else {
        playScanSuccessBeep();
        onSaved({
          type: "success",
          productId: product.id,
          message: `Stok "${product.name}" diperbarui: ${res.adjustment.stock_before} → ${res.adjustment.stock_after} ${product.unit}.`,
        });
      }
    } catch (err) {
      playErrorBeep();
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const previewToneClass = preview.errorMessage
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
    submitLabel = "Menyimpan...";
  } else if (needsApproval) {
    submitLabel = "Ajukan Persetujuan Admin";
  } else if (preview.isValid) {
    if (adjustmentType === "CORRECTION") {
      submitLabel = `Simpan Stok Fisik (${preview.stockBefore} → ${preview.stockAfter})`;
    } else {
      const sign =
        preview.signedDelta > 0
          ? `+${preview.signedDelta}`
          : String(preview.signedDelta);
      submitLabel = `Simpan ${meta.label} (${sign})`;
    }
  }

  return (
    <ModalDialog
      aria-label={`Ubah stok ${product.name}`}
      className="app-dialog-drawer"
      onDismiss={submitting ? undefined : onClose}
    >
      <div className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-zinc-200 flex flex-col">
        {/* Header Laci */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-start justify-between gap-4 bg-white shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-zinc-900 tracking-tight truncate">
              {product.name}
            </h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted flex-wrap">
              <span className="font-mono">{product.sku}</span>
              {product.barcode && (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono">{product.barcode}</span>
                </>
              )}
              <span aria-hidden="true">•</span>
              <span>{product.category_name}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-xs text-zinc-500">Stok saat ini</div>
              <div className="text-base font-extrabold font-mono tabular-nums text-zinc-900">
                {product.stock}{" "}
                <span className="text-xs font-sans font-semibold text-zinc-500">
                  {product.unit}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Tutup panel ubah stok"
              className="p-2 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body & Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {submitError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* 4 Pilihan Keperluan */}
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
                      onClick={() => handleSelectType(typeKey)}
                      className={`p-3 rounded-xl border text-left transition-colors duration-150 cursor-pointer active:scale-[0.99] ${
                        isActive
                          ? activeStyle
                          : "bg-white border-zinc-200 text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                          <span className={iconTone}>
                            {ACTION_ICONS[typeKey]}
                          </span>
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

            {/* Input Jumlah + Stepper + Preset */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="drawer-qty-input"
                  className="text-xs font-semibold text-zinc-700"
                >
                  {meta.quantityLabel} ({product.unit})
                </label>
                {adjustmentType === "CORRECTION" && (
                  <span className="text-xs text-ink-muted">
                    Stok sistem:{" "}
                    <strong className="font-mono text-zinc-800">
                      {product.stock}
                    </strong>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentNumeric <= minAllowed}
                  onClick={() => handleStep(-1)}
                  aria-label="Kurangi 1"
                  className="w-12 h-12 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 text-zinc-800 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <div className="relative flex-1">
                  <input
                    id="drawer-qty-input"
                    ref={qtyInputRef}
                    data-dialog-focus
                    type="text"
                    inputMode="numeric"
                    value={quantityInput}
                    onChange={(e) =>
                      setQuantityInput(e.target.value.replace(/[^\d]/g, ""))
                    }
                    placeholder={adjustmentType === "CORRECTION" ? "0" : "1"}
                    className="w-full h-12 px-4 pr-16 text-center font-mono font-extrabold text-xl tabular-nums text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 transition-colors"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500">
                    {product.unit}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  aria-label="Tambah 1"
                  className="w-12 h-12 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 text-zinc-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                {adjustmentType === "RESTOCK" &&
                  RESTOCK_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleAddPreset(val)}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-mono font-semibold text-zinc-700 cursor-pointer transition-colors"
                    >
                      +{val}
                    </button>
                  ))}

                {(adjustmentType === "DAMAGE" || adjustmentType === "LOSS") && (
                  <>
                    {REDUCTION_PRESETS.filter((val) => val <= product.stock).map(
                      (val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setQuantityInput(String(val))}
                          className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-mono font-semibold text-zinc-700 cursor-pointer transition-colors"
                        >
                          {val}
                        </button>
                      ),
                    )}
                    {product.stock > 0 && (
                      <button
                        type="button"
                        onClick={() => setQuantityInput(String(product.stock))}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 cursor-pointer transition-colors"
                      >
                        Semua ({product.stock})
                      </button>
                    )}
                  </>
                )}

                {adjustmentType === "CORRECTION" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setQuantityInput("0")}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 cursor-pointer transition-colors"
                    >
                      Rak kosong (0)
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuantityInput(String(product.stock))}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 cursor-pointer transition-colors"
                    >
                      Reset ke stok sistem ({product.stock})
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Catatan / Alasan */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="drawer-note-input"
                  className="text-xs font-semibold text-zinc-700"
                >
                  {noteRequired
                    ? "Alasan penyesuaian (pilih chip atau ketik)"
                    : "Catatan (opsional)"}
                </label>
                {!noteRequired && (
                  <span className="text-xs text-ink-muted">
                    Langsung tekan Enter untuk simpan cepat
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {meta.quickReasons.map((reason) => {
                  const isSelected = note.trim() === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setNote(reason)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-teal-50 border-teal-600 text-teal-900"
                          : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300"
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>

              <input
                id="drawer-note-input"
                type="text"
                required={noteRequired}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={meta.notePlaceholder}
                className="w-full h-10 px-3.5 text-sm text-zinc-900 bg-white border border-zinc-300 rounded-xl shadow-2xs placeholder:text-ink-muted focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 transition-colors"
              />
            </div>

            {/* Pratinjau Perubahan Stok */}
            <div
              className={`rounded-xl border p-4 transition-colors ${previewToneClass}`}
            >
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
            </div>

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
                  ). Data akan masuk ke tab Menunggu Persetujuan sebelum stok berubah.
                </span>
              </div>
            )}
          </div>

          {/* Sticky Drawer Footer */}
          <div className="px-6 py-4 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-11 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-700 cursor-pointer transition-colors disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`flex-1 h-11 px-5 rounded-xl text-sm font-bold shadow-xs transition-colors cursor-pointer active:scale-[0.98] disabled:bg-zinc-200 disabled:text-zinc-500 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 ${
                isNegativeAction
                  ? "bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white"
                  : "bg-action hover:bg-action-hover active:bg-action-pressed text-white"
              }`}
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
};
