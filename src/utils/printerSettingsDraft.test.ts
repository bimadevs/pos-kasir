import { describe, expect, it } from "vitest";
import type { PrinterConfig } from "../types/domain";
import {
  hasPrinterDraftChanges,
  normalizePrinterConfig,
  printerConfigFingerprint,
  shouldSyncPrinterDraft,
  VIRTUAL_PRINTER_NAME,
} from "./printerSettingsDraft";

describe("printerSettingsDraft — perlindungan draft dari polling 5 detik", () => {
  const saved: PrinterConfig = {
    printer_name: VIRTUAL_PRINTER_NAME,
    paper_width: 58,
    left_margin_chars: 0,
    auto_open_drawer: true,
    preview_on_screen: true,
  };

  it("menormalkan nilai kosong dengan fallback standar", () => {
    expect(normalizePrinterConfig(null)).toEqual(saved);
    expect(normalizePrinterConfig({ printer_name: "" })).toEqual(saved);
  });

  it("tidak memicu sinkronisasi ulang saat polling LAN mengembalikan nilai identik dalam objek baru", () => {
    const savedFp = printerConfigFingerprint(saved);
    const polledClone: PrinterConfig = { ...saved };
    const polledFp = printerConfigFingerprint(polledClone);

    expect(
      shouldSyncPrinterDraft({
        hasLoadedConfig: true,
        lastSyncedFingerprint: savedFp,
        nextSavedFingerprint: polledFp,
        isDirty: true,
      }),
    ).toBe(false);

    expect(
      shouldSyncPrinterDraft({
        hasLoadedConfig: true,
        lastSyncedFingerprint: savedFp,
        nextSavedFingerprint: polledFp,
        isDirty: false,
      }),
    ).toBe(false);
  });

  it("tetap melindungi draft belum disimpan meskipun config tersimpan berubah di latar belakang", () => {
    const oldFp = printerConfigFingerprint(saved);
    const newSavedFp = printerConfigFingerprint({
      ...saved,
      paper_width: 80,
    });

    expect(
      shouldSyncPrinterDraft({
        hasLoadedConfig: true,
        lastSyncedFingerprint: oldFp,
        nextSavedFingerprint: newSavedFp,
        isDirty: true,
      }),
    ).toBe(false);

    expect(
      shouldSyncPrinterDraft({
        hasLoadedConfig: true,
        lastSyncedFingerprint: oldFp,
        nextSavedFingerprint: newSavedFp,
        isDirty: false,
      }),
    ).toBe(true);
  });

  it("menyinkronkan form sekali ketika config pertama kali termuat", () => {
    expect(
      shouldSyncPrinterDraft({
        hasLoadedConfig: true,
        lastSyncedFingerprint: null,
        nextSavedFingerprint: printerConfigFingerprint(saved),
        isDirty: false,
      }),
    ).toBe(true);
  });

  it("mendeteksi perubahan pada seluruh 5 field pengaturan printer", () => {
    expect(hasPrinterDraftChanges({ ...saved }, saved)).toBe(false);
    expect(
      hasPrinterDraftChanges({ ...saved, printer_name: "EPSON TM-T82" }, saved),
    ).toBe(true);
    expect(
      hasPrinterDraftChanges({ ...saved, paper_width: 80 }, saved),
    ).toBe(true);
    expect(
      hasPrinterDraftChanges({ ...saved, left_margin_chars: 2 }, saved),
    ).toBe(true);
    expect(
      hasPrinterDraftChanges({ ...saved, auto_open_drawer: false }, saved),
    ).toBe(true);
    expect(
      hasPrinterDraftChanges({ ...saved, preview_on_screen: false }, saved),
    ).toBe(true);
  });
});
