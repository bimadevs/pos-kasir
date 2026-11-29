import React from "react";
import { AlertTriangle, Banknote, Clock, Store, X } from "lucide-react";
import type { CashierShift } from "../../types/domain";
import { formatDateTimeId, formatRupiah } from "../../utils/posCalculator";
import { ModalDialog } from "./ModalDialog";

interface LogoutBlockedModalProps {
  shift: CashierShift | null;
  errorMessage?: string | null;
  onCancel: () => void;
  onProceedCloseShift: (shift: CashierShift) => void;
}

export const LogoutBlockedModal: React.FC<LogoutBlockedModalProps> = ({
  shift,
  errorMessage,
  onCancel,
  onProceedCloseShift,
}) => {
  if (!shift) return null;

  return (
    <ModalDialog
      aria-labelledby="logout-blocked-title"
      aria-describedby="logout-blocked-desc"
      onDismiss={onCancel}
    >
      <div className="dialog-panel w-full max-w-md bg-white shadow-2xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-10 shrink-0 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <h2
              id="logout-blocked-title"
              className="text-base font-extrabold text-zinc-900 tracking-tight leading-snug"
            >
              Shift Masih Aktif
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup peringatan"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p id="logout-blocked-desc" className="text-sm text-zinc-700 leading-relaxed">
            Anda belum dapat keluar dari akun karena shift kasir masih terbuka.
            Tutup shift dan selesaikan rekap kas (Z-Report) terlebih dahulu sebelum logout.
          </p>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
            >
              {errorMessage}
            </p>
          )}

          <dl className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-zinc-600">
                <Store className="size-3.5 text-zinc-500" aria-hidden="true" />
                <span>Terminal</span>
              </dt>
              <dd className="font-bold text-zinc-900 text-right">
                {shift.terminal_name}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-1.5 text-zinc-600">
                <Clock className="size-3.5 text-zinc-500" aria-hidden="true" />
                <span>Dibuka pada</span>
              </dt>
              <dd className="font-semibold text-zinc-900 font-mono tabular-nums text-right">
                {formatDateTimeId(shift.opened_at)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-zinc-200/80">
              <dt className="flex items-center gap-1.5 text-zinc-600">
                <Banknote className="size-3.5 text-zinc-500" aria-hidden="true" />
                <span>Modal awal</span>
              </dt>
              <dd className="font-mono font-bold text-zinc-900 tabular-nums text-right">
                {formatRupiah(shift.opening_float)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center px-4 h-10 rounded-xl bg-white hover:bg-zinc-100 active:bg-zinc-200 active:scale-[0.98] text-zinc-700 hover:text-zinc-900 border border-zinc-300 shadow-2xs text-xs font-bold transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            data-dialog-focus
            onClick={() => onProceedCloseShift(shift)}
            className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            Tutup Shift Sekarang
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
