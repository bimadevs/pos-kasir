import { invoke } from "@tauri-apps/api/core";
import type {
  ApproveStockAdjustmentRequest,
  AuditLog,
  AuthSession,
  BackupPreview,
  CashMovement,
  CashMovementRequest,
  CashierShift,
  CloseShiftRequest,
  CommitOpnameSessionRequest,
  CreateHeldBillRequest,
  CreateOpnameSessionRequest,
  CreateSaleRequest,
  CreateStockAdjustmentRequest,
  CsvImportResult,
  FinancialReport,
  HealthCheckResponse,
  HeldBill,
  ImportProductsResult,
  LocalConfig,
  LocalPrinterInfo,
  LoginRequest,
  OpenShiftRequest,
  OpnameSessionDetail,
  PrinterConfig,
  PrintOutcome,
  Product,
  ProductFilter,
  ProductImportRow,
  ProductPriceTier,
  ProfitReport,
  RecalledHeldBill,
  ReceiptData,
  RecordOpnameScanRequest,
  RejectStockAdjustmentRequest,
  SaleWithItems,
  SalesReport,
  SalesReportFilter,
  SetPriceTiersRequest,
  SetupClientRequest,
  SetupServerRequest,
  ShiftReportData,
  StockAdjustment,
  StockAdjustmentRequest,
  StockAdjustmentResult,
  StockOpnameItem,
  StockOpnameSession,
  StockReport,
  StoreSettings,
  TerminalStatus,
  UpdateOpnameItemQtyRequest,
  UpdateStoreSettingsRequest,
  UpsertProductRequest,
  UpsertUserRequest,
  User,
  VoidSaleRequest,
} from "../types/domain";

/**
 * Mengekstrak pesan error yang ramah pengguna dari objek AppError Rust ({ code, message }) maupun string.
 */
export function extractErrorMessage(err: unknown): string {
  if (!err) return "Terjadi kesalahan yang tidak diketahui.";
  if (typeof err === "string") {
    try {
      const parsed = JSON.parse(err) as { message?: string };
      if (parsed && typeof parsed.message === "string") {
        return parsed.message;
      }
    } catch {
      return err;
    }
    return err;
  }
  if (typeof err === "object") {
    const obj = err as { message?: unknown; code?: unknown };
    if (typeof obj.message === "string") {
      return obj.message;
    }
  }
  return String(err);
}

function parseIpcError(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

export class IpcError extends Error {
  constructor(message: string, readonly code?: string, readonly updatedTotal?: number) {
    super(message);
  }
}

async function callCommand<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    const message = extractErrorMessage(err);
    if (
      cmd !== "auth_login" &&
      cmd !== "auth_logout" &&
      cmd !== "get_active_session" &&
      (message.includes("Sesi tidak valid atau telah berakhir") ||
        message.includes("Akun sudah tidak aktif"))
    ) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("muditamart:session-expired"));
      }
    }
    const response = typeof err === "string" ? parseIpcError(err) : err;
    const code =
      response && typeof response === "object" && "code" in response
        && typeof response.code === "string"
        ? response.code
        : undefined;
    if (code === "PriceChanged" && response && typeof response === "object"
        && "message" in response && typeof response.message === "number") {
      throw new IpcError("Total belanja berubah.", code, response.message);
    }
    if (code === "Maintenance") {
      throw new IpcError("Server sedang dalam pemeliharaan. Coba lagi setelah pemulihan selesai.", code);
    }
    throw new IpcError(message, code);
  }
}

export const ipc = {
  // 1. Setup & Status Terminal
  getTerminalStatus: () => callCommand<TerminalStatus>("get_terminal_status"),
  testClientConnection: (req: SetupClientRequest) =>
    callCommand<HealthCheckResponse>("test_client_connection", { req }),
  setupServerTerminal: (req: SetupServerRequest) =>
    callCommand<TerminalStatus>("setup_server_terminal", { req }),
  setupClientTerminal: (req: SetupClientRequest) =>
    callCommand<TerminalStatus>("setup_client_terminal", { req }),

  // 2. Autentikasi
  login: (req: LoginRequest) => callCommand<AuthSession>("auth_login", { req }),
  logout: (force = false) =>
    callCommand<void>("auth_logout", force ? { force: true } : undefined),
  getActiveSession: () =>
    callCommand<AuthSession | null>("get_active_session"),

  // 3. Produk & CSV
  listProducts: (filter: ProductFilter = {}) =>
    callCommand<Product[]>("list_products", { filter }),
  findProductByCode: (code: string) =>
    callCommand<Product>("find_product_by_code", { code }),
  upsertProduct: (req: UpsertProductRequest) =>
    callCommand<Product>("upsert_product", { req }),
  deactivateProduct: (productId: string) =>
    callCommand<void>("deactivate_product", { productId }),
  exportProductsCsv: () => callCommand<string>("export_products_csv"),
  importProductsCsv: (csvContent: string) =>
    callCommand<CsvImportResult>("import_products_csv", { csvContent }),
  importProducts: (rows: ProductImportRow[]) =>
    callCommand<ImportProductsResult>("import_products", { rows }),

  // 4. Inventaris & Stock Adjustment
  createStockAdjustment: (req: CreateStockAdjustmentRequest) =>
    callCommand<StockAdjustmentResult>("create_stock_adjustment", { req }),
  listStockAdjustments: (productId?: string | null) =>
    callCommand<StockAdjustment[]>("list_stock_adjustments", {
      productId: productId ?? null,
    }),
  listStockAdjustmentRequests: (status?: string | null) =>
    callCommand<StockAdjustmentRequest[]>("list_stock_adjustment_requests", {
      status: status ?? null,
    }),
  approveStockAdjustmentRequest: (req: ApproveStockAdjustmentRequest) =>
    callCommand<StockAdjustment>("approve_stock_adjustment_request", { req }),
  rejectStockAdjustmentRequest: (req: RejectStockAdjustmentRequest) =>
    callCommand<void>("reject_stock_adjustment_request", { req }),
  listAuditLogs: (entityName?: string | null, limit?: number | null) =>
    callCommand<AuditLog[]>("list_audit_logs", {
      entityName: entityName ?? null,
      limit: limit ?? null,
    }),

  // 5. Kasir (Sale, Reprint, Void, Held Bill)
  createSale: (req: CreateSaleRequest) =>
    callCommand<ReceiptData>("create_sale", { req }),
  listTodaySales: () => callCommand<SaleWithItems[]>("list_today_sales"),
  getSaleReceipt: (saleId: string, isReprint = true) =>
    callCommand<ReceiptData>("get_sale_receipt", { saleId, isReprint }),
  voidSale: (req: VoidSaleRequest) =>
    callCommand<SaleWithItems>("void_sale", { req }),
  createHeldBill: (req: CreateHeldBillRequest) =>
    callCommand<HeldBill>("create_held_bill", { req }),
  listHeldBills: () => callCommand<HeldBill[]>("list_held_bills"),
  consumeHeldBill: (heldBillId: string) =>
    callCommand<RecalledHeldBill>("consume_held_bill", { heldBillId }),
  deleteHeldBill: (heldBillId: string) =>
    callCommand<void>("delete_held_bill", { heldBillId }),

  // 6. Laporan, Pengguna, & Pengaturan Toko
  getSalesReport: (filter: SalesReportFilter) =>
    callCommand<SalesReport>("get_sales_report", { filter }),
  exportSalesReportCsv: (filter: SalesReportFilter) =>
    callCommand<string>("export_sales_report_csv", { filter }),
  getFinancialReport: (filter: SalesReportFilter) =>
    callCommand<FinancialReport>("get_financial_report", { filter }),
  getProfitReport: (filter: SalesReportFilter) =>
    callCommand<ProfitReport>("get_profit_report", { filter }),
  getStockReport: (category?: string | null, search?: string | null) =>
    callCommand<StockReport>("get_stock_report", {
      category: category ?? null,
      search: search ?? null,
    }),
  listUsers: () => callCommand<User[]>("list_users"),
  upsertUser: (req: UpsertUserRequest) =>
    callCommand<User>("upsert_user", { req }),
  getStoreSettings: () => callCommand<StoreSettings>("get_store_settings"),
  updateStoreSettings: (req: UpdateStoreSettingsRequest) =>
    callCommand<StoreSettings>("update_store_settings", { req }),

  // 7. Perangkat Keras Lokal & Database Backup
  listLocalPrinters: () => callCommand<string[]>("list_local_printers"),
  listLocalPrinterDetails: () =>
    callCommand<LocalPrinterInfo[]>("list_local_printer_details"),
  updatePrinterConfig: (printer: PrinterConfig) =>
    callCommand<LocalConfig>("update_printer_config", { printer }),
  printReceipt: (receipt: ReceiptData) =>
    callCommand<PrintOutcome>("print_receipt", { receipt }),
  kickCashDrawer: () => callCommand<PrintOutcome>("kick_cash_drawer"),
  testPrinterAndDrawer: (printer?: PrinterConfig, openDrawer = true) =>
    callCommand<PrintOutcome>("test_printer_and_drawer", {
      printer: printer ?? null,
      openDrawer,
    }),
  backupDatabase: (targetPath: string) =>
    callCommand<string>("backup_database", { targetPath }),
  previewBackup: (sourcePath: string) =>
    callCommand<BackupPreview>("preview_backup", { sourcePath }),
  restoreDatabase: (sourcePath: string, reviewed: BackupPreview) =>
    callCommand<void>("restore_database", { sourcePath, reviewed }),

  // 8. Manajemen Shift Kasir & Rekap Kas Laci
  openShift: (req: OpenShiftRequest) =>
    callCommand<CashierShift>("open_shift", { req }),
  getActiveShift: () =>
    callCommand<CashierShift | null>("get_active_shift"),
  recordCashMovement: (req: CashMovementRequest) =>
    callCommand<CashMovement>("record_cash_movement", { req }),
  getShiftXReport: (shiftId: string) =>
    callCommand<ShiftReportData>("get_shift_x_report", { shiftId }),
  closeShift: (req: CloseShiftRequest) =>
    callCommand<CashierShift>("close_shift", { req }),
  listShifts: (startDate?: string | null, endDate?: string | null) =>
    callCommand<CashierShift[]>("list_shifts", {
      startDate: startDate ?? null,
      endDate: endDate ?? null,
    }),
  printShiftReport: (report: ShiftReportData) =>
    callCommand<PrintOutcome>("print_shift_report", { report }),
  printThermalText: (text: string) =>
    callCommand<PrintOutcome>("print_thermal_text", { text }),

  // 9. Alur Stok Opname Fisik Massal
  createOpnameSession: (req: CreateOpnameSessionRequest) =>
    callCommand<StockOpnameSession>("create_opname_session", { req }),
  listOpnameSessions: (status?: string | null) =>
    callCommand<StockOpnameSession[]>("list_opname_sessions", {
      status: status ?? null,
    }),
  getOpnameSessionDetail: (sessionId: string) =>
    callCommand<OpnameSessionDetail>("get_opname_session_detail", { sessionId }),
  recordOpnameScan: (req: RecordOpnameScanRequest) =>
    callCommand<StockOpnameItem>("record_opname_scan", { req }),
  updateOpnameItemQty: (req: UpdateOpnameItemQtyRequest) =>
    callCommand<StockOpnameItem>("update_opname_item_qty", { req }),
  commitOpnameSession: (req: CommitOpnameSessionRequest) =>
    callCommand<StockOpnameSession>("commit_opname_session", { req }),
  cancelOpnameSession: (sessionId: string, reason: string) =>
    callCommand<StockOpnameSession>("cancel_opname_session", { sessionId, reason }),

  // 10. Harga Bertingkat / Tiered Pricing
  getProductPriceTiers: (productId: string) =>
    callCommand<ProductPriceTier[]>("get_product_price_tiers", { productId }),
  setProductPriceTiers: (req: SetPriceTiersRequest) =>
    callCommand<ProductPriceTier[]>("set_product_price_tiers", { req }),

  quitApplication: () => callCommand<void>("quit_application"),
};
