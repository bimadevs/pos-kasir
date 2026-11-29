import { ModalDialog } from "../layout/ModalDialog";
import React, { useEffect, useState } from "react";
import { Clock, PauseCircle, Play, Trash2, X } from "lucide-react";
import type { CartItem, HeldBill } from "../../types/domain";
import {
  calculateEffectiveUnitPrice,
  formatDateTimeId,
  formatRupiah,
} from "../../utils/posCalculator";

interface HeldBillsModalProps {
  isOpen: boolean;
  mode: "HOLD" | "RECALL";
  currentCart: CartItem[];
  heldBills: HeldBill[];
  loading: boolean;
  recalling: boolean;
  pendingRecallId: string | null;
  recallError: string | null;
  onClose: () => void;
  onConfirmHold: (holdLabel: string) => Promise<void>;
  onRecallBill: (billId: string) => Promise<void>;
  onDeleteBill: (billId: string) => Promise<void>;
}

export const HeldBillsModal: React.FC<HeldBillsModalProps> = ({
  isOpen,
  mode,
  currentCart,
  heldBills,
  loading,
  recalling,
  pendingRecallId,
  recallError,
  onClose,
  onConfirmHold,
  onRecallBill,
  onDeleteBill,
}) => {
  const [holdLabel, setHoldLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && mode === "HOLD") {
      setHoldLabel("");
    }
  }, [isOpen, mode]);

  if (!isOpen) {
    return null;
  }

  const handleHoldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentCart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      await onConfirmHold(holdLabel.trim() || "Pelanggan Umum");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog aria-label={mode === "HOLD" ? "Tahan transaksi" : "Daftar transaksi ditahan"} onDismiss={submitting || recalling || pendingRecallId ? undefined : onClose}>
      <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="bg-amber-800 text-white px-6 py-4 flex items-center justify-between border-b border-amber-700/80 shadow-xs">
          <div className="flex items-center gap-2.5">
            {mode === "HOLD" ? (
              <PauseCircle className="w-5 h-5 text-amber-200" />
            ) : (
              <Clock className="w-5 h-5 text-amber-200" />
            )}
            <div>
              <h3 className="font-extrabold text-base tracking-tight text-white">
                {mode === "HOLD"
                  ? "Tahan transaksi"
                  : `Transaksi ditahan (${heldBills.length})`}
              </h3>
              <p className="text-xs text-amber-100">
                {mode === "HOLD"
                  ? "Keranjang disimpan sementara tanpa mengunci stok produk."
                  : "Transaksi yang ditahan dapat dipanggil kembali dari terminal kasir mana pun."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            disabled={submitting || recalling || pendingRecallId !== null}
            className="text-amber-100 hover:text-white p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-amber-900/80"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === "HOLD" ? (
          <form onSubmit={handleHoldSubmit} className="p-6 space-y-4">
            <div>
              <label htmlFor="held-bill-note" className="block text-xs font-bold text-zinc-700 mb-1.5">
                Catatan atau nama pelanggan (opsional)
              </label>
              <input
                id="held-bill-note"
                type="text"
                data-dialog-focus
                value={holdLabel}
                onChange={(e) => setHoldLabel(e.target.value)}
                placeholder="Contoh: Ibu Rina (Ambil dompet di mobil)"
                className="w-full h-10 px-3.5 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-zinc-900 transition-colors shadow-2xs"
              />
            </div>

            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 text-xs text-zinc-600">
              <div className="font-bold text-zinc-800 mb-1.5">
                Ringkasan Keranjang ({currentCart.length} baris produk):
              </div>
              <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                {currentCart.map((item) => {
                  const unitPrice = calculateEffectiveUnitPrice(
                    item.product.selling_price,
                    item.product.discount_type,
                    item.product.discount_value
                  );
                  return (
                    <li key={item.product.id} className="flex justify-between items-center text-xs">
                      <span className="text-zinc-700">
                        {item.product.name} × {item.quantity}
                      </span>
                      <span className="font-mono font-bold text-zinc-900 tabular-nums">
                        {formatRupiah(unitPrice * item.quantity)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl border border-zinc-300 text-xs font-bold text-zinc-700 hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] transition-colors cursor-pointer shadow-2xs"
              >
                Batal (Esc)
              </button>
              <button
                type="submit"
                disabled={submitting || currentCart.length === 0}
                className="px-5 py-2.5 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {submitting ? "Menyimpan..." : "Tahan transaksi (Enter)"}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 overflow-y-auto flex-1 space-y-3">
            {recallError && <p role="alert" className="text-sm text-red-800">{recallError}</p>}
            {pendingRecallId ? (
              <button
                type="button"
                disabled={recalling}
                onClick={() => void onRecallBill(pendingRecallId)}
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                {recalling ? "Memeriksa pesanan…" : "Periksa ulang transaksi"}
              </button>
            ) : loading ? (
              <div className="py-12 text-center text-sm text-zinc-500">
                Memuat daftar transaksi yang ditahan...
              </div>
            ) : heldBills.length === 0 ? (
              <div className="py-12 text-center">
                <Clock className="w-10 h-10 text-zinc-300 mx-auto mb-2" />
                <div className="text-sm font-bold text-zinc-700">
                  Belum ada transaksi ditahan
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  Tekan <kbd className="kbd-key">F4</kbd> saat ada item di keranjang untuk menahan transaksi sementara.
                </p>
              </div>
            ) : (
              heldBills.map((bill) => (
                <div
                  key={bill.id}
                  className="border border-zinc-200/90 rounded-xl p-4 hover:border-zinc-300 transition-colors bg-white shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-zinc-900">
                          {bill.hold_label || "Pelanggan Umum"}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 font-bold">
                          {bill.items.length} produk
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5">
                        Ditahan oleh <strong>{bill.cashier_name}</strong> ({bill.terminal_name}) •{" "}
                        {formatDateTimeId(bill.created_at)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-zinc-500">Estimasi Total</div>
                      <div className="font-mono font-bold text-sm text-zinc-900 tabular-nums">
                        {formatRupiah(bill.estimated_total)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-zinc-100 flex items-center justify-between gap-2">
                    <div className="text-xs text-zinc-600 truncate max-w-md">
                      {bill.items
                        .map((i) => `${i.product_name} (×${i.quantity})`)
                        .join(", ")}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={recalling}
                        onClick={() => void onDeleteBill(bill.id)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Hapus Hold Bill"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={recalling}
                        onClick={() => void onRecallBill(bill.id)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Panggil ke Keranjang
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
