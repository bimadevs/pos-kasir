import { describe, expect, it } from "vitest";
import type { Product, StockAdjustment } from "../types/domain";
import {
  ADJUSTMENT_META,
  DEFAULT_STOCK_APPROVAL_THRESHOLDS,
  computeAdjustmentPreview,
  extractProductCategories,
  filterAndSortStockCatalog,
  filterProductsForStockSearch,
  filterStockAdjustments,
  findExactProductByCode,
  isNoteRequiredForType,
  isValidAdminPin,
  paginateItems,
  resolveSubmissionNote,
  willRequireAdminApproval,
} from "./stockAdjustment";

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "prod-1",
    sku: "SKU-001",
    barcode: "8991002101012",
    name: "Indomie Goreng 85g",
    category_name: "Makanan",
    unit: "bungkus",
    cost_price: 2500,
    selling_price: 3200,
    discount_type: "NONE",
    discount_value: 0,
    unit_discount_amount: 0,
    effective_unit_price: 3200,
    stock: 20,
    is_active: true,
    created_at: "2026-11-01T08:00:00Z",
    updated_at: "2026-11-01T08:00:00Z",
    ...overrides,
  };
}

function makeAdjustment(overrides: Partial<StockAdjustment> = {}): StockAdjustment {
  return {
    id: "adj-1",
    product_id: "prod-1",
    product_sku: "SKU-001",
    product_name: "Indomie Goreng 85g",
    user_id: "user-1",
    user_name: "Budi",
    terminal_name: "Kasir 1",
    adjustment_type: "RESTOCK",
    stock_before: 10,
    quantity_delta: 10,
    stock_after: 20,
    note: "Kulakan supplier",
    created_at: "2026-11-29T10:00:00Z",
    ...overrides,
  };
}

describe("stockAdjustment — kalkulasi pratinjau & kontrak backend", () => {
  it("menghitung RESTOCK dengan benar", () => {
    const product = makeProduct({ stock: 20, cost_price: 2500 });
    const preview = computeAdjustmentPreview(product, "RESTOCK", "12");

    expect(preview.isValid).toBe(true);
    expect(preview.errorMessage).toBeNull();
    expect(preview.stockBefore).toBe(20);
    expect(preview.signedDelta).toBe(12);
    expect(preview.stockAfter).toBe(32);
    expect(preview.requestQuantity).toBe(12);
    expect(preview.estimatedCostValue).toBe(30000);
    expect(preview.discrepancyPercent).toBe(60);
  });

  it("menghitung DAMAGE / LOSS dan menolak jika menghasilkan stok negatif (FR-INV-02)", () => {
    const product = makeProduct({ stock: 5, unit: "botol", cost_price: 4000 });

    const ok = computeAdjustmentPreview(product, "DAMAGE", "3");
    expect(ok.isValid).toBe(true);
    expect(ok.signedDelta).toBe(-3);
    expect(ok.stockAfter).toBe(2);
    expect(ok.requestQuantity).toBe(3);

    const overflow = computeAdjustmentPreview(product, "LOSS", "6");
    expect(overflow.isValid).toBe(false);
    expect(overflow.stockAfter).toBe(-1);
    expect(overflow.errorMessage).toContain("5 botol");
  });

  it("mengirim stok fisik aktual pada CORRECTION termasuk angka 0 (perbaikan bug FR-INV-01)", () => {
    const product = makeProduct({ stock: 12, cost_price: 3000 });

    const setToZero = computeAdjustmentPreview(product, "CORRECTION", "0");
    expect(setToZero.isValid).toBe(true);
    expect(setToZero.errorMessage).toBeNull();
    expect(setToZero.requestQuantity).toBe(0);
    expect(setToZero.stockAfter).toBe(0);
    expect(setToZero.signedDelta).toBe(-12);
    expect(setToZero.estimatedCostValue).toBe(36000);
    expect(setToZero.discrepancyPercent).toBe(100);

    const setHigher = computeAdjustmentPreview(product, "CORRECTION", "18");
    expect(setHigher.isValid).toBe(true);
    expect(setHigher.requestQuantity).toBe(18);
    expect(setHigher.stockAfter).toBe(18);
    expect(setHigher.signedDelta).toBe(6);

    const unchanged = computeAdjustmentPreview(product, "CORRECTION", "12");
    expect(unchanged.isValid).toBe(false);
    expect(unchanged.signedDelta).toBe(0);
    expect(unchanged.errorMessage).toContain("sama dengan stok sistem");
  });

  it("mengevaluasi ambang batas persetujuan Admin secara dinamis khusus peran STOCK (FR-INV-04)", () => {
    const product = makeProduct({ stock: 100, cost_price: 20000 });
    const smallChange = computeAdjustmentPreview(product, "RESTOCK", "2"); // Rp 40.000, 2%
    const bigValueChange = computeAdjustmentPreview(product, "RESTOCK", "5"); // Rp 100.000, 5%
    const bigPctChange = computeAdjustmentPreview(
      makeProduct({ stock: 10, cost_price: 1000 }),
      "DAMAGE",
      "1",
    ); // Rp 1.000, 10%

    expect(
      willRequireAdminApproval("STOCK", smallChange, DEFAULT_STOCK_APPROVAL_THRESHOLDS),
    ).toBe(false);
    expect(
      willRequireAdminApproval("STOCK", bigValueChange, DEFAULT_STOCK_APPROVAL_THRESHOLDS),
    ).toBe(true);
    expect(
      willRequireAdminApproval("STOCK", bigPctChange, DEFAULT_STOCK_APPROVAL_THRESHOLDS),
    ).toBe(true);
    // Admin tidak pernah masuk antrean persetujuan
    expect(
      willRequireAdminApproval("ADMIN", bigValueChange, DEFAULT_STOCK_APPROVAL_THRESHOLDS),
    ).toBe(false);
    // Ambang batas kustom dari store_settings dihormati
    expect(
      willRequireAdminApproval("STOCK", smallChange, {
        amountThreshold: 30000,
        percentThreshold: 25,
      }),
    ).toBe(true);
  });
});

describe("stockAdjustment — pencarian produk, filter riwayat, dan validasi PIN", () => {
  it("memprioritaskan kecocokan eksak barcode/SKU saat pencarian produk", () => {
    const p1 = makeProduct({ id: "1", sku: "AIR-01", barcode: "899111", name: "Air Mineral 600ml" });
    const p2 = makeProduct({ id: "2", sku: "AIR-02", barcode: "899111222", name: "Air Mineral 1500ml" });
    const p3 = makeProduct({ id: "3", sku: "MI-01", barcode: "899333", name: "Mie Air Rebus" });

    const results = filterProductsForStockSearch([p3, p2, p1], "899111");
    expect(results[0].id).toBe("1");
    expect(findExactProductByCode([p3, p2, p1], "air-02")?.id).toBe("2");
    expect(findExactProductByCode([p3, p2, p1], "899111")?.id).toBe("1");
  });

  it("menyaring riwayat berdasarkan kata kunci, jenis mutasi, dan produk terpilih", () => {
    const list = [
      makeAdjustment({ id: "a1", product_id: "p1", product_name: "Aqua 600ml", adjustment_type: "RESTOCK", note: "Nota #1" }),
      makeAdjustment({ id: "a2", product_id: "p1", product_name: "Aqua 600ml", adjustment_type: "DAMAGE", note: "Botol bocor" }),
      makeAdjustment({ id: "a3", product_id: "p2", product_name: "Beras 5kg", adjustment_type: "DAMAGE", note: "Karung robek" }),
    ];

    expect(
      filterStockAdjustments(list, { query: "", type: "DAMAGE", productId: null }).map((x) => x.id),
    ).toEqual(["a2", "a3"]);

    expect(
      filterStockAdjustments(list, { query: "", type: "ALL", productId: "p1" }).map((x) => x.id),
    ).toEqual(["a1", "a2"]);

    expect(
      filterStockAdjustments(list, { query: "bocor", type: "DAMAGE", productId: "p1" }).map((x) => x.id),
    ).toEqual(["a2"]);
  });

  it("memvalidasi PIN Admin 4 sampai 6 digit angka (FR-AUTH-04)", () => {
    expect(isValidAdminPin("123")).toBe(false);
    expect(isValidAdminPin("1234")).toBe(true);
    expect(isValidAdminPin("123456")).toBe(true);
    expect(isValidAdminPin("1234567")).toBe(false);
    expect(isValidAdminPin("12ab")).toBe(false);
  });

  it("menyediakan label Bahasa Indonesia dan chip alasan untuk seluruh jenis penyesuaian", () => {
    expect(ADJUSTMENT_META.RESTOCK.label).toBe("Barang Masuk");
    expect(ADJUSTMENT_META.CORRECTION.label).toBe("Set Stok Fisik");
    expect(ADJUSTMENT_META.DAMAGE.quickReasons.length).toBeGreaterThanOrEqual(2);
    expect(ADJUSTMENT_META.LOSS.quickReasons.length).toBeGreaterThanOrEqual(2);
  });
});

describe("stockAdjustment — katalog tabel stok, pagination, dan aturan catatan", () => {
  it("menyaring berdasarkan status stok, kategori, kata kunci, serta mengurutkan", () => {
    const items = [
      makeProduct({ id: "a", name: "Beras 5kg", category_name: "Sembako", stock: 0 }),
      makeProduct({ id: "b", name: "Aqua 600ml", category_name: "Minuman", stock: 3 }),
      makeProduct({ id: "c", name: "Teh Botol", category_name: "Minuman", stock: 25 }),
      makeProduct({ id: "d", name: "Gula 1kg", category_name: "Sembako", stock: 5 }),
    ];

    expect(extractProductCategories(items)).toEqual(["Minuman", "Sembako"]);

    expect(
      filterAndSortStockCatalog(items, {
        query: "",
        status: "OUT",
        category: "ALL",
        sort: "NAME_ASC",
      }).map((p) => p.id),
    ).toEqual(["a"]);

    expect(
      filterAndSortStockCatalog(items, {
        query: "",
        status: "LOW",
        category: "ALL",
        sort: "STOCK_ASC",
      }).map((p) => p.id),
    ).toEqual(["b", "d"]);

    expect(
      filterAndSortStockCatalog(items, {
        query: "",
        status: "ALL",
        category: "Minuman",
        sort: "STOCK_DESC",
      }).map((p) => p.id),
    ).toEqual(["c", "b"]);
  });

  it("melakukan pagination dengan clamping aman saat jumlah halaman menyusut", () => {
    const list = Array.from({ length: 60 }, (_, i) => i + 1);
    const p1 = paginateItems(list, 1, 25);
    expect(p1.pageItems).toHaveLength(25);
    expect(p1.totalPages).toBe(3);
    expect(p1.startIndex).toBe(1);
    expect(p1.endIndex).toBe(25);

    const overflowPage = paginateItems(list, 9, 25);
    expect(overflowPage.safePage).toBe(3);
    expect(overflowPage.pageItems).toHaveLength(10);
    expect(overflowPage.startIndex).toBe(51);
    expect(overflowPage.endIndex).toBe(60);

    const empty = paginateItems([], 1, 25);
    expect(empty.safePage).toBe(1);
    expect(empty.totalPages).toBe(1);
    expect(empty.startIndex).toBe(0);
    expect(empty.endIndex).toBe(0);
  });

  it("menjadikan catatan opsional untuk RESTOCK dan wajib untuk jenis lainnya", () => {
    expect(isNoteRequiredForType("RESTOCK")).toBe(false);
    expect(isNoteRequiredForType("DAMAGE")).toBe(true);
    expect(isNoteRequiredForType("LOSS")).toBe(true);
    expect(isNoteRequiredForType("CORRECTION")).toBe(true);

    expect(resolveSubmissionNote("RESTOCK", "   ")).toBe("Barang masuk");
    expect(resolveSubmissionNote("RESTOCK", "Nota #123")).toBe("Nota #123");
    expect(resolveSubmissionNote("DAMAGE", "Kemasan bocor")).toBe("Kemasan bocor");
  });
});
