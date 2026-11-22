import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Database,
  HardDriveDownload,
  HardDriveUpload,
  Network,
  Power,
  Printer,
  RefreshCw,
  Save,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTerminal } from "../context/TerminalContext";
import { ipc } from "../services/ipc";
import type { BackupPreview, LocalPrinterInfo, PrinterConfig } from "../types/domain";
import { todayLocalIsoDate } from "../utils/posCalculator";
import { APP_VERSION_LABEL } from "../version";

function readMaintenanceNote(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveMaintenanceNote(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Status remains visible for the current session when local storage is unavailable.
  }
}

function printerTestKey(config: PrinterConfig): string {
  return `muditamart:printer-test:${JSON.stringify([
    config.printer_name, config.paper_width, config.left_margin_chars ?? 0, config.auto_open_drawer,
  ])}`;
}

const VIRTUAL_PRINTER_NAME = "Mudita Mart Virtual Thermal Printer (Simulasi)";

function formatPrinterOptionLabel(
  info: LocalPrinterInfo,
  savedPrinterName: string
): string {
  const isSaved = info.name === savedPrinterName;
  const activeTag = isSaved ? "  ★ [Sedang Digunakan]" : "";

  if (info.is_virtual) {
    return `🖥️ ${info.name}${activeTag}`;
  }

  const statusDot = info.is_online ? "🟢" : "⚪";
  const portTag = info.port_name ? ` [${info.port_name}]` : "";
  const defaultTag = info.is_default ? " • Default Windows" : "";
  return `${statusDot} ${info.name}${portTag} — ${info.status_label}${defaultTag}${activeTag}`;
}

export const SettingsPage: React.FC = () => {
  const { isAdmin, logout } = useAuth();
  const { terminalStatus, refreshTerminalStatus, openReceiptPreview } =
    useTerminal();

  const cfg = terminalStatus?.config;
  const isServer = cfg?.terminal_mode === "SERVER";
  const savedPrinterName = cfg?.printer.printer_name || VIRTUAL_PRINTER_NAME;

  // Printer state (Local Terminal)
  const [printerDetails, setPrinterDetails] = useState<LocalPrinterInfo[]>([]);
  const [refreshingPrinters, setRefreshingPrinters] = useState<boolean>(false);
  const [printerName, setPrinterName] = useState<string>(savedPrinterName);
  const [paperWidth, setPaperWidth] = useState<number>(
    cfg?.printer.paper_width || 58
  );
  const [leftMarginChars, setLeftMarginChars] = useState<number>(
    cfg?.printer.left_margin_chars ?? 0
  );
  const [autoOpenDrawer, setAutoOpenDrawer] = useState<boolean>(
    cfg?.printer.auto_open_drawer ?? true
  );
  const [previewOnScreen, setPreviewOnScreen] = useState<boolean>(
    cfg?.printer.preview_on_screen ?? true
  );

  // Store & LAN state (Admin only)
  const [storeName, setStoreName] = useState<string>("");
  const [storeAddress, setStoreAddress] = useState<string>("");
  const [storePhone, setStorePhone] = useState<string>("");
  const [receiptFooter, setReceiptFooter] = useState<string>("");
  const [pairingCode, setPairingCode] = useState<string>("");
  const [stockApprovalAmountThreshold, setStockApprovalAmountThreshold] =
    useState<number>(100000);
  const [stockApprovalPercentThreshold, setStockApprovalPercentThreshold] =
    useState<number>(10);

  // Database Backup & Restore state (Admin on Server)
  const [backupPath, setBackupPath] = useState<string>(
    `muditamart-backup-${todayLocalIsoDate()}.db`
  );
  const [restorePath, setRestorePath] = useState("");
  const [restorePreview, setRestorePreview] = useState<BackupPreview | null>(null);
  const [databaseAction, setDatabaseAction] = useState<"backup" | "preview" | "restore" | null>(null);
  const databaseBusy = useRef(false);
  const savedPrinterTestKey = cfg ? printerTestKey(cfg.printer) : null;
  const lastBackupKey = "muditamart:last-backup";
  const [lastBackup, setLastBackup] = useState(() => readMaintenanceNote(lastBackupKey));
  const [printerTestResults, setPrinterTestResults] = useState<Record<string, string>>({});
  const lastPrinterTest = savedPrinterTestKey
    ? printerTestResults[savedPrinterTestKey] ?? readMaintenanceNote(savedPrinterTestKey)
    : null;

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const refreshPrinterList = useCallback(async (showFeedback = false) => {
    setRefreshingPrinters(true);
    try {
      const details = await ipc.listLocalPrinterDetails();
      setPrinterDetails(details);
      if (showFeedback) {
        const onlineCount = details.filter(
          (p) => !p.is_virtual && p.is_online
        ).length;
        setFeedback({
          type: "success",
          message: `Daftar printer diperbarui (${onlineCount} printer fisik berstatus Siap / Online).`,
        });
      }
    } catch {
      try {
        const names = await ipc.listLocalPrinters();
        setPrinterDetails(
          names.map((name) => ({
            name,
            port_name: null,
            driver_name: null,
            is_online: true,
            is_default: false,
            is_virtual: name === VIRTUAL_PRINTER_NAME,
            status_label:
              name === VIRTUAL_PRINTER_NAME
                ? "Mode Simulasi (Layar)"
                : "Terdeteksi di Spooler",
          }))
        );
      } catch (err) {
        if (showFeedback) {
          setFeedback({
            type: "error",
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } finally {
      setRefreshingPrinters(false);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    await refreshPrinterList(false);
    try {
      const settings = await ipc.getStoreSettings();
      setStoreName(settings.store_name);
      setStoreAddress(settings.store_address);
      setStorePhone(settings.store_phone);
      setReceiptFooter(settings.receipt_footer);
      setPairingCode(settings.pairing_code);
      setStockApprovalAmountThreshold(
        settings.stock_approval_amount_threshold ?? 100000
      );
      setStockApprovalPercentThreshold(
        settings.stock_approval_percent_threshold ?? 10
      );
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }, [refreshPrinterList]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (cfg?.printer) {
      setPrinterName(cfg.printer.printer_name || "Mudita Mart Virtual Thermal Printer (Simulasi)");
      setPaperWidth(cfg.printer.paper_width || 58);
      setLeftMarginChars(cfg.printer.left_margin_chars ?? 0);
      setAutoOpenDrawer(cfg.printer.auto_open_drawer ?? true);
      setPreviewOnScreen(cfg.printer.preview_on_screen ?? true);
    }
  }, [cfg]);

  const handleSavePrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const newPrinter: PrinterConfig = {
        printer_name: printerName,
        paper_width: paperWidth,
        left_margin_chars: leftMarginChars,
        auto_open_drawer: autoOpenDrawer,
        preview_on_screen: previewOnScreen,
      };
      await ipc.updatePrinterConfig(newPrinter);
      await refreshTerminalStatus();
      setFeedback({
        type: "success",
        message: "Konfigurasi printer lokal berhasil disimpan.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleTestPrint = async () => {
    const currentPrinter: PrinterConfig = {
        printer_name: printerName,
        paper_width: paperWidth,
        left_margin_chars: leftMarginChars,
        auto_open_drawer: autoOpenDrawer,
        preview_on_screen: previewOnScreen,
    };
    const testKey = printerTestKey(currentPrinter);
    const noteTest = (status: string) => {
      const result = `${status} · ${new Date().toLocaleString("id-ID")}`;
      saveMaintenanceNote(testKey, result);
      setPrinterTestResults((previous) => ({ ...previous, [testKey]: result }));
    };
    try {
      const outcome = await ipc.testPrinterAndDrawer(
        currentPrinter,
        autoOpenDrawer
      );
      noteTest(outcome.simulated ? "Simulasi berhasil" : "Uji dikirim ke printer");
      openReceiptPreview(
        {
          store_name: storeName || "Mudita Mart",
          store_address: storeAddress || "Jl. Contoh No. 1",
          store_phone: storePhone || "0812-0000-0000",
          receipt_footer: receiptFooter || "Terima kasih!",
          is_reprint: false,
          sale: {
            id: "test",
            shift_id: null,
            receipt_number: "TEST-PRINT-0001",
            cashier_id: "test",
            cashier_name_snapshot: "Test Printer",
            terminal_name: cfg?.terminal_name || "Terminal",
            subtotal: 15000,
            discount_total: 0,
            total_amount: 15000,
            cash_received: 20000,
            change_amount: 5000,
            status: "COMPLETED",
            voided_by_user_id: null,
            voided_by_name_snapshot: null,
            void_reason: null,
            voided_at: null,
            transaction_date: new Date().toISOString().slice(0, 10),
            created_at: new Date().toISOString(),
          },
          items: [],
        },
        outcome
      );
      setFeedback({
        type: "success",
        message: outcome.simulated
          ? "Simulasi cetak berhasil."
          : `Uji dikirim ke "${outcome.printer_name}". Periksa hasil cetak di printer.`,
      });
    } catch (err) {
      noteTest("Uji gagal");
      setFeedback({
        type: "error",
        message: `Gagal test print: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  };

  const handleOpenCashDrawer = async () => {
    try {
      const outcome = await ipc.kickCashDrawer();
      setFeedback({
        type: "success",
        message: `Sinyal buka laci kasir (RJ11 0x1B 0x70) berhasil dikirim ke "${outcome.printer_name}".`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: `Gagal membuka laci kasir: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  };

  const handleSaveStore = async (
    e: React.FormEvent,
    regenerateCode: boolean = false
  ) => {
    e.preventDefault();
    if (!isAdmin) return;
    try {
      const updated = await ipc.updateStoreSettings({
        store_name: storeName.trim(),
        store_address: storeAddress.trim(),
        store_phone: storePhone.trim(),
        receipt_footer: receiptFooter.trim(),
        regenerate_pairing_code: regenerateCode,
        stock_approval_amount_threshold: Number(stockApprovalAmountThreshold) || 0,
        stock_approval_percent_threshold: Number(stockApprovalPercentThreshold) || 0,
      });
      setStoreName(updated.store_name);
      setStoreAddress(updated.store_address);
      setStorePhone(updated.store_phone);
      setReceiptFooter(updated.receipt_footer);
      setPairingCode(updated.pairing_code);
      setStockApprovalAmountThreshold(updated.stock_approval_amount_threshold);
      setStockApprovalPercentThreshold(updated.stock_approval_percent_threshold);
      await refreshTerminalStatus();
      setFeedback({
        type: "success",
        message: regenerateCode
          ? `Pairing Code LAN baru berhasil dibuat: ${updated.pairing_code}`
          : "Profil toko & teks struk berhasil diperbarui.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const runDatabaseAction = async (
    action: NonNullable<typeof databaseAction>,
    operation: () => Promise<void>,
  ) => {
    if (databaseBusy.current) return;
    databaseBusy.current = true;
    setDatabaseAction(action);
    setFeedback(null);
    try {
      await operation();
    } catch (err) {
      setFeedback({ type: "error", message: err instanceof Error ? err.message : String(err) });
    } finally {
      databaseBusy.current = false;
      setDatabaseAction(null);
    }
  };

  const handleBackupDatabase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupPath.trim()) return;
    void runDatabaseAction("backup", async () => {
      const savedPath = await ipc.backupDatabase(backupPath.trim());
      const savedAt = new Date().toISOString();
      saveMaintenanceNote(lastBackupKey, savedAt);
      setLastBackup(savedAt);
      setFeedback({ type: "success", message: `Cadangan disimpan di ${savedPath}` });
    });
  };

  const handlePreviewBackup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restorePath.trim()) return;
    setRestorePreview(null);
    void runDatabaseAction("preview", async () => {
      setRestorePreview(await ipc.previewBackup(restorePath.trim()));
    });
  };

  const handleRestoreDatabase = () => {
    if (!restorePreview) return;
    void runDatabaseAction("restore", async () => {
      await ipc.restoreDatabase(restorePath.trim(), restorePreview);
      setRestorePreview(null);
      await logout();
    });
  };

  const lanIps = terminalStatus?.local_lan_ips || [];

  const effectivePrinters: LocalPrinterInfo[] = React.useMemo(() => {
    const list =
      printerDetails.length > 0
        ? [...printerDetails]
        : [
            {
              name: VIRTUAL_PRINTER_NAME,
              port_name: "VIRTUAL",
              driver_name: "Mudita Mart ESC/POS Simulator",
              is_online: true,
              is_default: false,
              is_virtual: true,
              status_label: "Mode Simulasi (Layar)",
            },
          ];

    for (const candidate of [savedPrinterName, printerName]) {
      if (candidate && !list.some((p) => p.name === candidate)) {
        list.unshift({
          name: candidate,
          port_name: null,
          driver_name: null,
          is_online: false,
          is_default: false,
          is_virtual: candidate === VIRTUAL_PRINTER_NAME,
          status_label: "Tidak Terdeteksi di Spooler",
        });
      }
    }
    return list;
  }, [printerDetails, savedPrinterName, printerName]);

  const selectedPrinterInfo =
    effectivePrinters.find((p) => p.name === printerName) ??
    effectivePrinters[0];
  const isSelectedSaved = printerName === savedPrinterName;

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-zinc-100/70 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-zinc-900 tracking-tight">
            Pengaturan Perangkat, Toko &amp; Pemeliharaan Sistem
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Konfigurasi printer thermal ESC/POS lokal, laci uang RJ11, jaringan LAN, serta Backup/Restore SQLite.
          </p>
        </div>
        <div className="text-right">
          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-mono text-xs font-bold border border-emerald-300 shadow-2xs">
            Mudita Mart {APP_VERSION_LABEL}
          </span>
          <div className="text-[11px] text-zinc-500 mt-1 font-medium">
            Dikembangkan oleh <strong className="font-semibold text-zinc-700">BimaDev</strong>
          </div>
        </div>
      </div>

      <section aria-label="Kesiapan terminal" className="rounded-xl border border-zinc-200 bg-white px-5 py-4">
        <h2 className="text-sm font-bold text-zinc-900">Kesiapan terminal</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4 text-xs lg:grid-cols-4">
          <div><dt className="text-zinc-600">Versi aplikasi</dt><dd className="mt-1 font-semibold">{APP_VERSION_LABEL}</dd></div>
          <div><dt className="text-zinc-600">Server LAN</dt><dd className="mt-1 font-semibold">{terminalStatus?.lan_connected ? (isServer ? "Melayani LAN" : "Terhubung") : "Tidak terhubung"}</dd></div>
          {isServer && isAdmin && (
            <div><dt className="text-zinc-600">Cadangan terakhir</dt><dd className="mt-1 font-semibold">{lastBackup ? new Date(lastBackup).toLocaleString("id-ID") : "Belum tercatat"}</dd></div>
          )}
          <div><dt className="text-zinc-600">Uji printer tersimpan</dt><dd className="mt-1 font-semibold">{lastPrinterTest ?? "Belum diuji"}</dd></div>
        </dl>
      </section>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`px-4 py-3 rounded-xl border flex items-center justify-between text-xs font-semibold ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline ml-4 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-12 gap-5">
        {/* Card 1: Local Printer & Cash Drawer Configuration (6 cols) */}
        <div className="col-span-6 bg-white rounded-2xl border border-zinc-200 shadow-2xs p-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-200">
            <Printer className="w-5 h-5 text-teal-600" />
            <div>
              <h2 className="font-bold text-sm text-zinc-900">
                Printer Struk Thermal &amp; Laci Kasir (Terminal Lokal)
              </h2>
              <p className="text-[11px] text-zinc-500">
                Berlaku khusus pada PC terminal ini ({cfg?.terminal_name}).
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSavePrinter(e)}
            className="space-y-4 text-xs"
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold uppercase tracking-wider text-zinc-600">
                  Pilih Printer Thermal (Win32 Spooler / Simulasi)
                </label>
                <button
                  type="button"
                  onClick={() => void refreshPrinterList(true)}
                  disabled={refreshingPrinters}
                  title="Pindai ulang daftar printer dan status Online/Offline di Windows Spooler"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${refreshingPrinters ? "animate-spin" : ""}`}
                  />
                  Segarkan Daftar
                </button>
              </div>
              <select
                value={printerName}
                onChange={(e) => setPrinterName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-zinc-300 rounded-xl bg-white text-zinc-900 font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
              >
                {effectivePrinters.map((p) => (
                  <option key={p.name} value={p.name}>
                    {formatPrinterOptionLabel(p, savedPrinterName)}
                  </option>
                ))}
              </select>

              {selectedPrinterInfo && (
                <div className="mt-2 px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedPrinterInfo.is_virtual ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        <span>🖥️</span>
                        {selectedPrinterInfo.status_label}
                      </span>
                    ) : selectedPrinterInfo.is_online ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        {selectedPrinterInfo.status_label}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-bold bg-zinc-200/70 text-zinc-700 border border-zinc-300">
                        <span className="w-2 h-2 rounded-full bg-zinc-400" />
                        {selectedPrinterInfo.status_label}
                      </span>
                    )}

                    {selectedPrinterInfo.port_name &&
                      !selectedPrinterInfo.is_virtual && (
                        <span className="px-2 py-0.5 rounded-md font-mono font-semibold bg-white text-zinc-700 border border-zinc-200">
                          Port: {selectedPrinterInfo.port_name}
                        </span>
                      )}

                    {selectedPrinterInfo.is_default && (
                      <span className="px-2 py-0.5 rounded-md font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                        Default Windows
                      </span>
                    )}
                  </div>

                  <div>
                    {isSelectedSaved ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-teal-50 text-teal-800 border border-teal-200">
                        ★ Sedang Digunakan
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        Belum Disimpan — Klik &ldquo;Simpan Printer&rdquo;
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Ukuran Lebar Kertas Thermal
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaperWidth(58)}
                  className={`py-2.5 px-3 rounded-xl border font-bold text-xs transition-colors cursor-pointer ${
                    paperWidth === 58
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                  }`}
                >
                  58mm (32 Karakter / Baris)
                </button>
                <button
                  type="button"
                  onClick={() => setPaperWidth(80)}
                  className={`py-2.5 px-3 rounded-xl border font-bold text-xs transition-colors cursor-pointer ${
                    paperWidth === 80
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                  }`}
                >
                  80mm (48 Karakter / Baris)
                </button>
              </div>
            </div>

            {/* Offset Margin Kiri (Presisi Tengah Kertas Fisik) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-bold uppercase tracking-wider text-zinc-600 text-xs">
                  Offset Margin Kiri (Presisi Tengah)
                </label>
                <span className="text-xs font-semibold text-teal-600 bg-teal-50 px-2.5 py-0.5 rounded-md border border-teal-200">
                  {leftMarginChars === 0
                    ? "0 Spasi (Bawaan Printer)"
                    : `+${leftMarginChars} Spasi (~${(leftMarginChars * 1.5).toFixed(1)} mm)`}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 mb-2">
                Geser cetakan struk ke kanan apabila hasil cetak pada kertas printer fisik Anda terlalu mepet ke sisi kiri.
              </p>
              <div className="grid grid-cols-7 gap-1.5">
                {[0, 1, 2, 3, 4, 5, 6].map((spaces) => (
                  <button
                    key={spaces}
                    type="button"
                    onClick={() => setLeftMarginChars(spaces)}
                    className={`py-2 px-1 rounded-lg border font-mono font-bold text-xs transition-colors cursor-pointer text-center ${
                      leftMarginChars === spaces
                        ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                        : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
                    }`}
                  >
                    {spaces === 0 ? "0" : `+${spaces}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2.5 font-semibold text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoOpenDrawer}
                  onChange={(e) => setAutoOpenDrawer(e.target.checked)}
                  className="rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                />
                Otomatis kirim sinyal buka laci kasir (RJ11 Pulse 0x1B 0x70) saat bayar
              </label>

              <label className="flex items-center gap-2.5 font-semibold text-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewOnScreen}
                  onChange={(e) => setPreviewOnScreen(e.target.checked)}
                  className="rounded border-zinc-300 text-teal-600 focus:ring-teal-500"
                />
                Tampilkan pratinjau struk di layar setelah transaksi selesai
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-zinc-200">
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 active:bg-teal-700 active:scale-[0.98] text-white font-bold transition-all cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Printer
              </button>
              <button
                type="button"
                onClick={() => void handleTestPrint()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 active:scale-[0.98] text-amber-950 font-bold transition-all cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Test Print Struk
              </button>
              <button
                type="button"
                onClick={() => void handleOpenCashDrawer()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-zinc-300 hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-zinc-700 font-semibold transition-all cursor-pointer shadow-2xs"
              >
                Test Buka Laci (RJ11)
              </button>
            </div>
          </form>
        </div>

        {/* Card 2: Store Profile & LAN Pairing (6 cols) */}
        <div className="col-span-6 bg-white rounded-2xl border border-zinc-200 shadow-2xs p-5 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-zinc-200">
            <img
              src="/logo-emblem.png"
              alt="Logo Mudita Mart"
              className="w-10 h-10 rounded-lg object-contain bg-emerald-50 border border-emerald-200 p-0.5 shadow-2xs"
            />
            <div>
              <h2 className="font-bold text-sm text-zinc-900">
                Identitas Minimarket &amp; Konektivitas LAN
              </h2>
              <p className="text-[11px] text-zinc-500">
                Header/footer struk dan kode penyandingan untuk Client Terminal.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveStore(e, false)}
            className="space-y-3.5 text-xs"
          >
            <div>
              <label className="block font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Nama Minimarket / Toko
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-xl disabled:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold uppercase tracking-wider text-zinc-600 mb-1">
                  Alamat Toko
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  className="w-full px-3.5 py-2 border border-zinc-300 rounded-xl disabled:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
                />
              </div>
              <div>
                <label className="block font-bold uppercase tracking-wider text-zinc-600 mb-1">
                  Nomor Telepon
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={storePhone}
                  onChange={(e) => setStorePhone(e.target.value)}
                  className="w-full px-3.5 py-2 border border-zinc-300 rounded-xl disabled:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Pesan Kaki Struk (Footer)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full px-3.5 py-2 border border-zinc-300 rounded-xl disabled:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
              />
            </div>

            {/* Ambang Batas Persetujuan Selisih Stok (Role Petugas Stok) */}
            <div className="pt-2 border-t border-zinc-200">
              <label className="block font-bold text-zinc-800 mb-0.5">
                Ambang Batas Persetujuan Stok (Role Petugas Stok)
              </label>
              <p className="text-[11px] text-zinc-500 mb-2">
                Jika penyesuaian stok oleh Petugas Stok melebihi salah satu batas di bawah, perubahan wajib disetujui Admin via PIN.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-600 mb-1">
                    Ambang Nominal Selisih HPP (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    disabled={!isAdmin}
                    value={stockApprovalAmountThreshold}
                    onChange={(e) =>
                      setStockApprovalAmountThreshold(
                        Math.max(0, parseInt(e.target.value, 10) || 0)
                      )
                    }
                    className="w-full px-3.5 py-2 border border-zinc-300 rounded-xl font-mono disabled:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
                  />
                  <p className="text-[10px] text-zinc-400 mt-1">
                    Standar: Rp 100.000 (|Qty Fisik - Sistem| &times; HPP)
                  </p>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 mb-1">
                    Ambang Persentase Perubahan (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!isAdmin}
                    value={stockApprovalPercentThreshold}
                    onChange={(e) =>
                      setStockApprovalPercentThreshold(
                        Math.max(0, parseInt(e.target.value, 10) || 0)
                      )
                    }
                    className="w-full px-3.5 py-2 border border-zinc-300 rounded-xl font-mono disabled:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all"
                  />
                  <p className="text-[10px] text-zinc-400 mt-1">
                    Standar: 10% (Persentase perubahan kuantitas)
                  </p>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="pt-1">
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 active:bg-teal-700 active:scale-[0.98] text-white font-bold transition-all cursor-pointer shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan Identitas Toko
                </button>
              </div>
            )}
          </form>

          {/* LAN Info Box */}
          <div className="bg-emerald-50/70 text-emerald-950 rounded-xl p-4 space-y-2.5 text-xs border border-emerald-200">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-bold text-emerald-900">
                <Network className="w-4 h-4 text-emerald-600" />
                Mode Terminal: {cfg?.terminal_mode} ({cfg?.terminal_name})
              </span>
              <span className="font-mono text-emerald-700 font-semibold">
                Port LAN: {cfg?.server_bind_port || 3847}
              </span>
            </div>

            <div className="text-emerald-800">
              IP LAN Terdeteksi:{" "}
              <span className="font-mono font-bold text-emerald-950">
                {lanIps.join(", ") || "127.0.0.1"}
              </span>
            </div>

            {isAdmin && isServer && pairingCode && (
              <div className="flex items-center justify-between pt-2 border-t border-emerald-200">
                <div>
                  <span className="text-emerald-700 block text-[11px] font-semibold">
                    Pairing Code LAN
                  </span>
                  <span className="font-mono font-extrabold text-lg tracking-widest text-amber-600">
                    {pairingCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => void handleSaveStore(e, true)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-300 active:scale-[0.98] text-emerald-900 font-bold transition-all cursor-pointer shadow-2xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Acak Ulang Kode
                </button>
              </div>
            )}
            {isAdmin && isServer && cfg?.lan_certificate && (
              <label className="block border-t border-emerald-200 pt-2 font-semibold text-emerald-950">
                Sertifikat LAN untuk Client Terminal
                <textarea
                  value={cfg.lan_certificate}
                  onFocus={(event) => event.currentTarget.select()}
                  readOnly
                  rows={3}
                  className="mt-1.5 block w-full select-text rounded-lg border border-emerald-200 bg-white p-2 font-mono text-xs font-normal text-zinc-800 focus:ring-2 focus:ring-emerald-600"
                />
              </label>
            )}
          </div>
        </div>

        {/* Card 3: SQLite Backup, Restore & Server Shutdown (12 cols, Admin on Server) */}
        {isAdmin && isServer && (
          <div className="col-span-12 bg-white rounded-2xl border border-zinc-200 shadow-2xs p-5">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-200">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-teal-600" />
                <div>
                  <h2 className="font-bold text-sm text-zinc-900">
                    Pemeliharaan Database SQLite (Backup &amp; Restore Online)
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    Menggunakan <code>VACUUM INTO</code> agar aman dieksekusi meskipun Server sedang melayani transaksi LAN.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void ipc.quitApplication()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 active:bg-rose-200 active:scale-[0.98] border border-rose-200 text-rose-700 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                title="Matikan Server Terminal dan keluar dari proses latar belakang"
              >
                <Power className="w-4 h-4" />
                Matikan Server &amp; Keluar Aplikasi
              </button>
            </div>

            <div className="grid grid-cols-2 gap-6 text-xs">
              <form
                onSubmit={(e) => void handleBackupDatabase(e)}
                className="space-y-3"
              >
                <label className="block font-bold uppercase tracking-wider text-zinc-600">
                  1. Buat Cadangan Database (Backup SQLite)
                </label>
                <p className="text-zinc-500">
                  Simpan cadangan setiap hari. Gunakan path ke media atau lokasi yang terpisah dari PC Server Terminal.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    aria-label="Lokasi penyimpanan cadangan"
                    disabled={databaseAction !== null}
                    value={backupPath}
                    onChange={(e) => setBackupPath(e.target.value)}
                    placeholder="muditamart-backup.db"
                    className="flex-1 px-3.5 py-2 font-mono border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all placeholder:text-zinc-400"
                  />
                  <button
                    type="submit"
                    disabled={databaseAction !== null}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 disabled:opacity-50 hover:bg-teal-500 active:bg-teal-700 active:scale-[0.98] text-white font-bold shrink-0 transition-all cursor-pointer shadow-xs"
                  >
                    <HardDriveDownload className="w-4 h-4" />
                    {databaseAction === "backup" ? "Mencadangkan…" : "Buat cadangan"}
                  </button>
                </div>
              </form>

              <form
                onSubmit={handlePreviewBackup}
                className="space-y-3"
              >
                <label className="block font-bold uppercase tracking-wider text-zinc-600">
                  2. Pulihkan Database dari File Cadangan (Restore)
                </label>
                <p className="text-zinc-500">
                  Tutup semua shift aktif dan tinjau file cadangan sebelum memulihkan. Sistem membuat salinan pengaman sebelum mengganti database aktif.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    aria-label="Lokasi file yang akan dipulihkan"
                    disabled={databaseAction !== null}
                    value={restorePath}
                    onChange={(e) => {
                      setRestorePath(e.target.value);
                      setRestorePreview(null);
                    }}
                    placeholder="C:\Cadangan\muditamart-backup.db"
                    className="flex-1 px-3.5 py-2 font-mono border border-zinc-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-all placeholder:text-zinc-400"
                  />
                  <button
                    type="submit"
                    disabled={databaseAction !== null}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 disabled:opacity-50 hover:bg-amber-500 active:bg-amber-700 active:scale-[0.98] text-white font-bold shrink-0 transition-all cursor-pointer shadow-xs"
                  >
                    <HardDriveUpload className="w-4 h-4" />
                    {databaseAction === "preview" ? "Memeriksa…" : "Tinjau cadangan"}
                  </button>
                </div>
                {restorePreview && (
                  <section aria-label="Konfirmasi pemulihan" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
                    <p role="status" className="font-semibold">Cadangan diperbarui {new Date(restorePreview.modified_at_ms).toLocaleString("id-ID")}</p>
                    <p className="break-all">{restorePreview.path}</p>
                    <dl className="space-y-1">
                      <div><dt className="inline font-semibold">Struk terakhir di database aktif</dt> <dd className="inline">{restorePreview.active_latest_receipt ?? "Belum ada"}</dd></div>
                      <div><dt className="inline font-semibold">Struk terakhir di cadangan</dt> <dd className="inline">{restorePreview.backup_latest_receipt ?? "Belum ada"}</dd></div>
                    </dl>
                    <p>Data yang lebih baru akan terganti. Operasi terminal berhenti selama pemulihan. Semua pengguna perlu masuk kembali.</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={databaseAction !== null} onClick={handleRestoreDatabase} className="rounded-lg bg-rose-800 px-3 py-2 font-bold text-white disabled:opacity-50">
                        {databaseAction === "restore" ? "Memulihkan…" : "Konfirmasi dan pulihkan"}
                      </button>
                      <button type="button" disabled={databaseAction !== null} onClick={() => setRestorePreview(null)} className="rounded-lg border border-amber-700 px-3 py-2 font-semibold">Batal</button>
                    </div>
                  </section>
                )}
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
