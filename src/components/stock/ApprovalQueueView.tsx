import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { ipc } from "../../services/ipc";
import type {
  AdjustmentType,
  StockAdjustmentRequest,
} from "../../types/domain";
import { formatDateTimeId, formatRupiah } from "../../utils/posCalculator";
import {
  ADJUSTMENT_META,
  isValidAdminPin,
  type StockApprovalThresholds,
} from "../../utils/stockAdjustment";
import { ModalDialog } from "../layout/ModalDialog";

interface ApprovalQueueViewProps {
  requests: readonly StockAdjustmentRequest[];
  isAdmin: boolean;
  thresholds: StockApprovalThresholds;
  onResolved: (feedbackMessage: string) => void;
  onModalOpenChange?: (open: boolean) => void;
}

const BADGE_TONES: Record<AdjustmentType, string> = {
  RESTOCK: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  DAMAGE: "bg-rose-50 text-rose-800 border-rose-200/80",
  LOSS: "bg-rose-50 text-rose-800 border-rose-200/80",
  CORRECTION: "bg-teal-50 text-teal-800 border-teal-200/80",
};

export const ApprovalQueueView: React.FC<ApprovalQueueViewProps> = ({
  requests,
  isAdmin,
  thresholds,
  onResolved,
  onModalOpenChange,
}) => {
  const [modalAction, setModalAction] = useState<"APPROVE" | "REJECT" | null>(
    null,
  );
  const [selectedReq, setSelectedReq] = useState<StockAdjustmentRequest | null>(
    null,
  );
  const [adminPin, setAdminPin] = useState<string>("");
  const [rejectReason, setRejectReason] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const openModal = (
    req: StockAdjustmentRequest,
    action: "APPROVE" | "REJECT",
  ) => {
    setSelectedReq(req);
    setModalAction(action);
    setAdminPin("");
    setRejectReason("");
    setModalError(null);
    onModalOpenChange?.(true);
  };

  const closeModal = () => {
    if (actionLoading) return;
    setModalAction(null);
    setSelectedReq(null);
    setAdminPin("");
    setRejectReason("");
    setModalError(null);
    onModalOpenChange?.(false);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReq || !modalAction) return;

    if (!isValidAdminPin(adminPin)) {
      setModalError("PIN Admin harus terdiri dari 4 sampai 6 digit angka.");
      return;
    }

    if (modalAction === "REJECT" && !rejectReason.trim()) {
      setModalError("Alasan penolakan wajib diisi.");
      return;
    }

    setActionLoading(true);
    setModalError(null);
    try {
      if (modalAction === "APPROVE") {
        await ipc.approveStockAdjustmentRequest({
          request_id: selectedReq.id,
          admin_pin: adminPin.trim(),
        });
        const productName = selectedReq.product_name;
        setModalAction(null);
        setSelectedReq(null);
        onModalOpenChange?.(false);
        onResolved(
          `Pengajuan stok "${productName}" telah disetujui dan stok diperbarui.`,
        );
      } else {
        await ipc.rejectStockAdjustmentRequest({
          request_id: selectedReq.id,
          admin_pin: adminPin.trim(),
          rejection_reason: rejectReason.trim(),
        });
        const productName = selectedReq.product_name;
        setModalAction(null);
        setSelectedReq(null);
        onModalOpenChange?.(false);
        onResolved(`Pengajuan stok "${productName}" telah ditolak.`);
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : String(err));
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xs overflow-hidden">
      <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4 flex-wrap bg-zinc-50/50">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
          <div>
            <h2 className="font-bold text-sm text-zinc-900">
              Antrean Persetujuan Perubahan Stok
            </h2>
            <p className="text-xs text-zinc-600 mt-0.5">
              Pengajuan dari Petugas Stok dengan nilai ≥{" "}
              <span className="font-mono font-semibold text-zinc-800">
                {formatRupiah(thresholds.amountThreshold)}
              </span>{" "}
              atau selisih ≥{" "}
              <span className="font-mono font-semibold text-zinc-800">
                {thresholds.percentThreshold}%
              </span>{" "}
              memerlukan PIN Admin.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200 tabular-nums">
          {requests.length} menunggu
        </span>
      </div>

      <div className="p-5">
        {requests.length === 0 ? (
          <div className="text-center py-14 px-4">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2.5" />
            <h3 className="font-bold text-sm text-zinc-900">
              Tidak ada pengajuan tertunda
            </h3>
            <p className="text-xs text-zinc-600 mt-1 max-w-md mx-auto">
              Seluruh penyesuaian stok sudah selesai diproses atau masih berada di bawah batas persetujuan toko.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200">
            {requests.map((req) => {
              const meta = ADJUSTMENT_META[req.adjustment_type];
              return (
                <div
                  key={req.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_TONES[req.adjustment_type]}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="text-sm font-bold text-zinc-900">
                        {req.product_name}
                      </span>
                      <span className="font-mono text-xs text-ink-muted">
                        {req.product_sku}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 rounded-xl px-3.5 py-2.5 border border-zinc-200/80 text-xs">
                      <div>
                        <span className="text-zinc-500 block">Perubahan</span>
                        <span
                          className={`font-mono font-bold text-sm tabular-nums ${
                            req.quantity_delta >= 0
                              ? "text-emerald-700"
                              : "text-rose-700"
                          }`}
                        >
                          {req.quantity_delta >= 0
                            ? `+${req.quantity_delta}`
                            : req.quantity_delta}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Nilai HPP</span>
                        <span className="font-mono font-bold text-sm text-zinc-900 tabular-nums">
                          {formatRupiah(req.total_estimated_value)}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Selisih</span>
                        <span
                          className={`font-mono font-bold text-sm tabular-nums ${
                            req.discrepancy_percent >= thresholds.percentThreshold
                              ? "text-rose-700"
                              : "text-zinc-800"
                          }`}
                        >
                          {req.discrepancy_percent}%
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Diajukan oleh</span>
                        <span className="font-semibold text-zinc-800 truncate block">
                          {req.requested_by_name} ({req.terminal_name})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 flex-wrap text-xs text-zinc-600">
                      <div>
                        <span className="font-semibold text-zinc-800">
                          Catatan:{" "}
                        </span>
                        <span>{req.reason || "-"}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-ink-muted tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDateTimeId(req.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex md:flex-col gap-2 shrink-0">
                    {isAdmin ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openModal(req, "APPROVE")}
                          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal(req, "REJECT")}
                          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 active:bg-rose-100 active:scale-[0.98] text-rose-700 font-bold text-xs transition-colors cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          Tolak
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        Menunggu Admin
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Otorisasi PIN Admin */}
      {modalAction && selectedReq && (
        <ModalDialog
          aria-label="Otorisasi persetujuan stok"
          onDismiss={actionLoading ? undefined : closeModal}
        >
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`w-5 h-5 ${
                    modalAction === "APPROVE" ? "text-teal-700" : "text-rose-600"
                  }`}
                />
                <h3 className="text-base font-extrabold text-zinc-900 tracking-tight">
                  {modalAction === "APPROVE"
                    ? "Setujui Perubahan Stok"
                    : "Tolak Pengajuan Stok"}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirm(e)}>
              <div className="p-6 space-y-4">
                {modalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="p-3.5 bg-zinc-50 rounded-xl border border-zinc-200 space-y-1.5">
                  <div className="font-bold text-zinc-900 text-sm">
                    {selectedReq.product_name}
                  </div>
                  <div className="text-zinc-600 text-xs">
                    <span className="font-mono">{selectedReq.product_sku}</span> •{" "}
                    {ADJUSTMENT_META[selectedReq.adjustment_type].label} •{" "}
                    {selectedReq.requested_by_name}
                  </div>
                  <div className="pt-2 mt-2 border-t border-zinc-200 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-zinc-500 block">Perubahan</span>
                      <span
                        className={`font-mono font-bold text-sm tabular-nums ${
                          selectedReq.quantity_delta >= 0
                            ? "text-emerald-700"
                            : "text-rose-700"
                        }`}
                      >
                        {selectedReq.quantity_delta >= 0
                          ? `+${selectedReq.quantity_delta}`
                          : selectedReq.quantity_delta}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Nilai HPP</span>
                      <span className="font-mono font-bold text-sm text-zinc-900 tabular-nums">
                        {formatRupiah(selectedReq.total_estimated_value)}
                      </span>
                    </div>
                  </div>
                </div>

                {modalAction === "REJECT" && (
                  <div>
                    <label
                      htmlFor="reject-reason-input"
                      className="block text-xs font-semibold text-zinc-700 mb-1.5"
                    >
                      Alasan penolakan
                    </label>
                    <textarea
                      id="reject-reason-input"
                      rows={2}
                      required
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Contoh: Barang sudah diperiksa ulang dan masih layak jual."
                      className="w-full px-3.5 py-2 text-sm text-zinc-900 border border-zinc-300 rounded-xl focus:outline-none focus:border-rose-600 focus:ring-2 focus:ring-rose-500/20 placeholder:text-ink-muted"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="approval-admin-pin"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 mb-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-zinc-500" />
                    PIN Admin (4–6 digit)
                  </label>
                  <input
                    id="approval-admin-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    data-dialog-focus
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="••••••"
                    className="w-full h-11 px-3.5 font-mono text-center text-lg tracking-widest font-bold text-zinc-900 border border-zinc-300 rounded-xl focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={actionLoading}
                  className="h-10 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-700 cursor-pointer transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !isValidAdminPin(adminPin)}
                  className={`h-10 px-5 rounded-xl text-white text-xs font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    modalAction === "APPROVE"
                      ? "bg-action hover:bg-action-hover active:bg-action-pressed"
                      : "bg-rose-600 hover:bg-rose-700 active:bg-rose-800"
                  }`}
                >
                  {actionLoading
                    ? "Memproses..."
                    : modalAction === "APPROVE"
                      ? "Konfirmasi Setujui"
                      : "Konfirmasi Tolak"}
                </button>
              </div>
            </form>
          </div>
        </ModalDialog>
      )}
    </div>
  );
};
