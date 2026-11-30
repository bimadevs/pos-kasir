import { ModalDialog } from "../layout/ModalDialog";
import React, { useState } from "react";
import { Ban, BarChart3, Eye, History, Printer, X } from "lucide-react";
import type { Sale, SaleWithItems } from "../../types/domain";
import { formatDateTimeId, formatRupiah } from "../../utils/posCalculator";
import { VoidPinModal } from "./VoidPinModal";

interface TodaySalesDrawerProps {
  isOpen: boolean;
  sales: SaleWithItems[];
  loading: boolean;
  onClose: () => void;
  onReprintSale: (saleId: string) => Promise<void>;
  onVoidSale: (
    saleId: string,
    adminPin: string,
    voidReason: string
  ) => Promise<void>;
  onOpenReports?: () => void;
}

export const TodaySalesDrawer: React.FC<TodaySalesDrawerProps> = ({
  isOpen,
  sales,
  loading,
  onClose,
  onReprintSale,
  onVoidSale,
  onOpenReports,
}) => {
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);

  if (!isOpen) {
    return null;
  }

  return (
    <ModalDialog aria-label="Riwayat transaksi hari ini" className="app-dialog-drawer" onDismiss={onClose}>
      <div className="bg-white w-full max-w-2xl h-full shadow-2xl border-l border-zinc-200 flex flex-col">
        {/* Header */}
        <div className="bg-emerald-700 text-white px-6 py-4 flex items-center justify-between border-b border-emerald-800/80 shadow-xs">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-base tracking-tight text-white">
                Riwayat Transaksi Hari Ini (F6)
              </h3>
              <p className="text-xs text-emerald-100">
                Cetak ulang struk atau batalkan transaksi di hari yang sama.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat transaksi"
            className="text-emerald-100 hover:text-white p-1.5 rounded-lg cursor-pointer transition-colors hover:bg-emerald-800/80"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-sm text-zinc-500 font-medium">
              Memuat transaksi hari ini...
            </div>
          ) : sales.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500 font-medium">
              Belum ada transaksi penjualan pada hari ini.
            </div>
          ) : (
            sales.map(({ sale, items }) => {
              const isVoided = sale.status === "VOIDED";
              const isExpanded = expandedSaleId === sale.id;

              return (
                <div
                  key={sale.id}
                  className={`border rounded-2xl p-4 transition-colors shadow-2xs ${
                    isVoided
                      ? "bg-rose-50/40 border-rose-200"
                      : "bg-white border-zinc-200/90 hover:border-zinc-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-zinc-900">
                          {sale.receipt_number}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                            isVoided
                              ? "bg-rose-50 text-rose-800 border-rose-200/80"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                          }`}
                        >
                          {isVoided ? "Dibatalkan" : "Selesai"}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 mt-1">
                        Kasir: <strong>{sale.cashier_name_snapshot}</strong> ({sale.terminal_name}) •{" "}
                        {formatDateTimeId(sale.created_at)}
                      </div>
                      {isVoided && sale.void_reason && (
                        <div className="text-xs text-rose-700 mt-1.5 font-medium leading-relaxed">
                          Alasan pembatalan: &ldquo;{sale.void_reason}&rdquo; (oleh{" "}
                          {sale.voided_by_name_snapshot || "Admin"})
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <div
                        className={`font-mono font-extrabold text-base tabular-nums ${
                          isVoided ? "line-through text-ink-muted" : "text-zinc-900"
                        }`}
                      >
                        {formatRupiah(sale.total_amount)}
                      </div>
                      <div className="text-xs text-zinc-500 font-mono mt-0.5">
                        Tunai: {formatRupiah(sale.cash_received)} • Kembali:{" "}
                        {formatRupiah(sale.change_amount)}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Line Items */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-zinc-100 bg-zinc-50 rounded-xl p-3 text-xs space-y-1.5">
                      <div className="font-bold text-zinc-700 mb-1">
                        Rincian Item ({items.length} baris):
                      </div>
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-zinc-700"
                        >
                          <span>
                            {item.product_name_snapshot} × {item.quantity} @{" "}
                            {formatRupiah(item.selling_price_snapshot)}
                            {item.unit_discount_amount > 0 &&
                              ` (Diskon -${formatRupiah(item.unit_discount_amount)})`}
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-zinc-900">
                            {formatRupiah(item.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-3 pt-2.5 border-t border-zinc-100 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSaleId(isExpanded ? null : sale.id)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-300 hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-xs font-bold text-zinc-700 cursor-pointer transition-colors shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isExpanded ? "Tutup Rincian" : `Rincian (${items.length})`}
                    </button>

                    {!isVoided && (
                      <>
                        <button
                          type="button"
                          onClick={() => void onReprintSale(sale.id)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-zinc-800 text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Cetak Ulang
                        </button>
                        <button
                          type="button"
                          onClick={() => setVoidTarget(sale)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 active:bg-rose-100 active:scale-[0.98] border border-rose-200 text-rose-600 hover:text-rose-700 text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Batalkan transaksi
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {onOpenReports && (
          <div className="p-4 border-t border-zinc-200 bg-zinc-50 flex items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">
              Butuh laporan komprehensif, laba, keuangan, atau periode lainnya?
            </div>
            <button
              type="button"
              onClick={onOpenReports}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-action hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold transition-colors shadow-xs shrink-0 cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              Buka laporan lengkap
            </button>
          </div>
        )}

        <VoidPinModal
          sale={voidTarget}
          onClose={() => setVoidTarget(null)}
          onConfirmVoid={async (saleId, adminPin, voidReason) => {
            await onVoidSale(saleId, adminPin, voidReason);
          }}
        />
      </div>
    </ModalDialog>
  );
};
