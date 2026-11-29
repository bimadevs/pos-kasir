import React, { useEffect, useRef, useState } from "react";
import { Banknote, X } from "lucide-react";
import { ModalDialog } from "../layout/ModalDialog";
import { formatRupiah, parseWholeRupiah } from "../../utils/posCalculator";

interface PaymentModalProps {
  isOpen: boolean;
  totalAmount: number;
  previousTotal?: number;
  receivedBeforeReview?: number;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirmCashPayment: (cashReceived: number) => void;
}

const QUICK_DENOMINATIONS = [10_000, 20_000, 50_000, 100_000, 150_000, 200_000];

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  totalAmount,
  previousTotal,
  receivedBeforeReview,
  submitting,
  errorMessage,
  onClose,
  onConfirmCashPayment,
}) => {
  const [cashInput, setCashInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setCashInput(String(receivedBeforeReview ?? totalAmount));
      inputRef.current?.select();
    }
  }, [isOpen, totalAmount, receivedBeforeReview]);

  if (!isOpen) return null;

  const parsedCash = parseWholeRupiah(cashInput);
  const validCash = parsedCash !== null;
  const changeAmount = validCash ? parsedCash - totalAmount : 0;
  const isSufficient = validCash && changeAmount >= 0 && totalAmount >= 0;

  const fillCash = (amount: number) => {
    setCashInput(String(amount));
    inputRef.current?.focus();
  };

  return (
    <ModalDialog
      aria-label="Pembayaran tunai"
      onDismiss={submitting ? undefined : onClose}
      onKeyDown={(event) => {
        if (event.key === "F9") {
          event.preventDefault();
          if (!submitting) fillCash(totalAmount);
        } else if (event.key === "Enter" && event.repeat) {
          event.preventDefault();
        }
      }}
    >
      <div className="dialog-panel w-full max-w-lg overflow-y-auto bg-white">
        {/* Header */}
        <div className="bg-emerald-700 text-white px-6 py-4 flex items-center justify-between border-b border-emerald-800/80 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Banknote className="w-5 h-5 text-amber-300" />
            <h3 className="font-extrabold text-base tracking-tight text-white">Pembayaran tunai</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pembayaran"
            disabled={submitting}
            className="text-emerald-100 hover:text-white p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-emerald-800/80"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (isSufficient && !submitting) onConfirmCashPayment(parsedCash);
          }}
          className="space-y-4 p-5"
        >
          {previousTotal !== undefined && (
            <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              Total berubah dari {formatRupiah(previousTotal)} menjadi {formatRupiah(totalAmount)}. Periksa uang yang diterima sebelum membayar.
            </p>
          )}
          {errorMessage && (
            <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          {/* Total Tagihan */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <span className="text-sm font-semibold text-emerald-800">Total tagihan</span>
            <div className="text-amount font-extrabold font-mono text-emerald-950 tabular-nums">
              {formatRupiah(totalAmount)}
            </div>
          </div>

          {/* Input Nominal Uang Diterima */}
          <div>
            <label htmlFor="payment-cash" className="mb-1.5 block text-sm font-semibold text-zinc-800">
              Uang diterima (Rp)
            </label>
            <input
              ref={inputRef}
              id="payment-cash"
              data-dialog-focus
              type="text"
              inputMode="numeric"
              aria-describedby="payment-cash-status"
              aria-invalid={cashInput !== "" && !validCash}
              value={cashInput}
              onChange={(e) => setCashInput(e.target.value)}
              disabled={submitting}
              className="w-full px-4 py-3 text-amount font-mono font-bold text-zinc-900 bg-zinc-50/70 border border-zinc-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 rounded-xl focus:outline-none focus:bg-white tabular-nums transition-colors shadow-2xs"
              placeholder="Masukkan nominal uang diterima..."
            />
          </div>

          {/* Tombol Pecahan Cepat */}
          <div>
            <div className="text-xs font-bold text-zinc-500 mb-2">
              Nominal Cepat
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => fillCash(totalAmount)}
                className="col-span-3 py-2 px-3 rounded-xl bg-teal-50 hover:bg-teal-100/80 active:scale-[0.98] border border-teal-200 text-teal-900 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
              >
                <span>Uang pas ({formatRupiah(totalAmount)})</span>
                <kbd className="kbd-key">F9</kbd>
              </button>
              {QUICK_DENOMINATIONS.map((denom) => (
                <button
                  key={denom}
                  type="button"
                  disabled={submitting}
                  onClick={() => fillCash(denom)}
                  className="py-2 px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200/80 active:bg-zinc-200 active:scale-[0.98] border border-zinc-200 text-zinc-800 font-mono font-bold text-xs tabular-nums transition-colors cursor-pointer shadow-2xs"
                >
                  {formatRupiah(denom)}
                </button>
              ))}
            </div>
          </div>

          {/* Kalkulasi Kembalian */}
          <div id="payment-cash-status" role="status"
            className={`rounded-xl p-4 border flex items-center justify-between ${
              isSufficient
                ? "bg-zinc-50 border-zinc-200"
                : "bg-rose-50/80 border-rose-200"
            }`}
          >
            <span
              className={`text-xs font-bold  ${
                isSufficient ? "text-zinc-700" : "text-rose-700"
              }`}
            >
              {!validCash ? "Masukkan nominal rupiah utuh" : isSufficient ? "Kembalian" : "Kurang bayar"}
            </span>
            <span
              className={`text-amount font-bold font-mono tabular-nums ${
                isSufficient ? "text-emerald-800" : "text-rose-600"
              }`}
            >
              {validCash ? formatRupiah(Math.abs(changeAmount)) : null}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-200">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-zinc-300 text-zinc-700 hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            >
              Batal (Esc)
            </button>
            <button
              type="submit"
              disabled={!isSufficient || submitting}
              className="px-6 py-2.5 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-xs font-extrabold tracking-wide shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100"
            >
              {submitting ? "Memproses..." : "Bayar & cetak struk"}
              {!submitting && <kbd className="kbd-key ml-2">Enter</kbd>}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
};
