import { ModalDialog } from "../layout/ModalDialog";
import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Printer,
  X,
} from "lucide-react";
import { useTerminal } from "../../context/TerminalContext";
import { ipc } from "../../services/ipc";
import { formatRupiah } from "../../utils/posCalculator";
import type { ReceiptData } from "../../types/domain";
import {
  renderFallbackReceiptText,
  wrapFallbackWords,
} from "../../utils/receiptFormatter";

export { renderFallbackReceiptText, wrapFallbackWords };

export const ReceiptPreviewModal: React.FC = () => {
  const {
    previewReceipt,
    previewOutcome,
    previewPrintError,
    openReceiptPreview,
    closeReceiptPreview,
    terminalStatus,
  } = useTerminal();

  const [printing, setPrinting] = useState(false);
  const printingRef = useRef(false);
  const printAgainButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [statusMessage, setStatusMessage] = useState<{ receipt: ReceiptData; error: string } | null>(null);
  const printError = (statusMessage?.receipt === previewReceipt ? statusMessage?.error : null) ?? previewPrintError;

  useEffect(() => {
    if (!previewReceipt || printing) return;
    (printError ? printAgainButton.current : closeButton.current)?.focus();
  }, [printError, previewReceipt, printing]);

  const handlePrintAgain = async () => {
    if (!previewReceipt || printingRef.current) return;
    printingRef.current = true;
    setPrinting(true);
    setStatusMessage(null);
    try {
      const reprintData: ReceiptData = {
        ...previewReceipt,
        is_reprint: true,
      };
      const outcome = await ipc.printReceipt(reprintData);
      openReceiptPreview(reprintData, outcome);

    } catch (err) {
      setStatusMessage({ receipt: previewReceipt, error: err instanceof Error ? err.message : String(err) });
    } finally {
      printingRef.current = false;
      setPrinting(false);
    }
  };

  if (!previewReceipt) return null;

  const paperWidth =
    previewOutcome?.paper_width ??
    terminalStatus?.config.printer.paper_width ??
    58;
  const leftMarginChars =
    previewOutcome?.left_margin_chars ??
    terminalStatus?.config.printer.left_margin_chars ??
    0;
  const cols = paperWidth === 80 ? 48 : 32;

  const renderedText =
    previewOutcome?.rendered_text ||
    (previewReceipt ? renderFallbackReceiptText(previewReceipt, cols, leftMarginChars) : "");

  const receipt = previewReceipt;

  return (
    <ModalDialog
      aria-label="Pratinjau struk kasir"
      onDismiss={printing ? undefined : closeReceiptPreview}
      onKeyDown={(event) => {
        if (event.repeat || printingRef.current) return;
        if (event.key === "F10") {
          event.preventDefault();
          void handlePrintAgain();
        } else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
          event.preventDefault();
          closeReceiptPreview();
        }
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Topbar */}
        <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center justify-between border-b border-emerald-800/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-800/80 border border-emerald-600/60 flex items-center justify-center text-amber-300">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm tracking-wide text-white">
                  Pratinjau struk
                </h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-800 text-emerald-100 border border-emerald-600/60">
                  {paperWidth}mm • {cols} Kolom
                </span>
                {leftMarginChars > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-400 text-amber-950 border border-amber-300">
                    +{leftMarginChars} Spasi
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-100 truncate max-w-xs sm:max-w-sm">
                {previewOutcome?.simulated
                  ? "Printer simulasi"
                  : `Target: ${
                      previewOutcome?.printer_name ??
                      terminalStatus?.config.printer.printer_name ??
                      "Printer bawaan"
                    }`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeReceiptPreview}
            disabled={printing}
            className="text-emerald-100 hover:text-white p-1.5 rounded-lg hover:bg-emerald-800/80 transition-colors cursor-pointer"
            title="Tutup (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-5 py-3">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-zinc-700">
            <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
            {receipt.sale.status === "VOIDED" ? "Transaksi dibatalkan"
              : receipt.is_reprint ? "Cetak ulang" : "Pembayaran tercatat"}
          </span>
          <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-emerald-950">
            Kembalian
            <strong className="font-mono text-amount font-bold tabular-nums [overflow-wrap:anywhere]">
              {formatRupiah(receipt.sale.change_amount)}
            </strong>
          </span>
        </div>

        {printError ? (
          <div role="alert" className="space-y-1 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-950">
            <p className="font-semibold">Pembayaran {receipt?.sale.receipt_number} tercatat. Struk gagal dicetak.</p>
            <p>{printError}</p>
            <p>Periksa printer lalu cetak ulang.</p>
          </div>
        ) : previewOutcome && (
          <p role="status" className="border-b border-teal-200 bg-teal-50 px-5 py-2 text-xs text-teal-900">
            {previewOutcome.simulated ? "Pratinjau dari printer simulasi." : "Struk dikirim ke printer."}
          </p>
        )}

        {/* Scrollable Receipt Area */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-zinc-200/90 flex justify-center flex-1">
          {/* Authentic Monospaced ESC/POS Thermal Receipt */}
          <div
            className={`thermal-paper bg-white text-zinc-900 shadow-md border border-zinc-300 p-5 sm:p-6 rounded-xs select-all overflow-x-auto ${
              paperWidth === 80 ? "w-full max-w-[440px]" : "w-full max-w-[340px]"
            }`}
          >
            <pre className="font-mono text-xs leading-relaxed whitespace-pre m-0">
              {renderedText}
            </pre>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="bg-zinc-50 border-t border-zinc-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-zinc-500">
            <kbd className="kbd-key">Esc</kbd> untuk menutup
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {previewReceipt && (
              <button
                type="button"
                ref={printAgainButton}
                data-dialog-focus={printError ? "" : undefined}
                onClick={() => void handlePrintAgain()}
                disabled={printing}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-zinc-800 text-xs font-bold transition-colors disabled:control-muted cursor-pointer shadow-2xs"
              >
                <Printer className="w-4 h-4" />
                {printing ? "Mencetak..." : "Cetak ulang struk (F10)"}
              </button>
            )}
            <button
              type="button"
              onClick={closeReceiptPreview}
              disabled={printing}
              ref={closeButton}
              data-dialog-focus={printError ? undefined : ""}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-action hover:bg-action-hover active:bg-action-pressed active:scale-[0.98] text-white transition-colors cursor-pointer shadow-xs"
            >
              Selesai (Enter)
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
