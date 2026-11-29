import type { PrinterConfig } from "../types/domain";

export const VIRTUAL_PRINTER_NAME =
  "Mudita Mart Virtual Thermal Printer (Simulasi)";

export function normalizePrinterConfig(
  printer?: Partial<PrinterConfig> | null,
): PrinterConfig {
  return {
    printer_name: printer?.printer_name || VIRTUAL_PRINTER_NAME,
    paper_width: printer?.paper_width || 58,
    left_margin_chars: printer?.left_margin_chars ?? 0,
    auto_open_drawer: printer?.auto_open_drawer ?? true,
    preview_on_screen: printer?.preview_on_screen ?? true,
  };
}

export function printerConfigFingerprint(config: PrinterConfig): string {
  return JSON.stringify([
    config.printer_name,
    config.paper_width,
    config.left_margin_chars ?? 0,
    config.auto_open_drawer,
    config.preview_on_screen,
  ]);
}

export function hasPrinterDraftChanges(
  draft: PrinterConfig,
  saved: PrinterConfig,
): boolean {
  return printerConfigFingerprint(draft) !== printerConfigFingerprint(saved);
}

/**
 * Menentukan apakah draft form printer lokal boleh disinkronkan dari config tersimpan.
 * Mencegah polling LAN berkala (yang membuat objek terminalStatus baru setiap 5 detik)
 * menimpa pilihan printer yang sedang diedit pengguna sebelum disimpan.
 */
export function shouldSyncPrinterDraft(params: {
  hasLoadedConfig: boolean;
  lastSyncedFingerprint: string | null;
  nextSavedFingerprint: string;
  isDirty: boolean;
}): boolean {
  if (!params.hasLoadedConfig) return false;
  if (params.lastSyncedFingerprint === null) return true;
  if (params.lastSyncedFingerprint === params.nextSavedFingerprint) return false;
  return !params.isDirty;
}
