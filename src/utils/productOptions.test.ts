import { describe, expect, it } from "vitest";
import {
  STANDARD_PRODUCT_CATEGORIES,
  STANDARD_PRODUCT_UNITS,
  buildCategoryOptions,
  buildUnitOptions,
  normalizeCategoryName,
  normalizeUnitName,
  resolveCanonicalOption,
} from "./productOptions";

describe("productOptions — standarisasi & anti-typo kategori dan satuan", () => {
  it("menormalkan kategori ke Title Case sambil menjaga singkatan 2-3 huruf besar", () => {
    expect(normalizeCategoryName("  alat   tulis  ")).toBe("Alat Tulis");
    expect(normalizeCategoryName("obat & kesehatan")).toBe("Obat & Kesehatan");
    expect(normalizeCategoryName("MINUMAN")).toBe("Minuman");
    expect(normalizeCategoryName("ATK")).toBe("ATK");
    expect(normalizeCategoryName("   ")).toBe("");
  });

  it("menormalkan satuan ke huruf kecil tanpa spasi berlebih", () => {
    expect(normalizeUnitName("  PCS ")).toBe("pcs");
    expect(normalizeUnitName("Bungkus")).toBe("bungkus");
    expect(normalizeUnitName("  Botol  ")).toBe("botol");
    expect(normalizeUnitName("")).toBe("");
  });

  it("menggabungkan daftar standar dengan nilai katalog tanpa duplikat beda huruf", () => {
    const categories = buildCategoryOptions(
      [
        { category_name: "minuman" },
        { category_name: "Frozen Food" },
        { category_name: "  frozen   food " },
        { category_name: "UMUM" },
      ],
      "Kosmetik",
    );

    expect(categories[0]).toBe("Umum");
    expect(categories).not.toContain("Rokok");
    expect(categories.filter((c) => c.toLowerCase() === "minuman")).toHaveLength(1);
    expect(categories).toContain("Frozen Food");
    expect(categories).toContain("Kosmetik");

    const units = buildUnitOptions(
      [{ unit: "PCS" }, { unit: "galon" }, { unit: "Galon" }],
      "tray",
    );

    expect(units[0]).toBe("pcs");
    expect(units).toContain("bungkus");
    expect(units.filter((u) => u.toLowerCase() === "pcs")).toHaveLength(1);
    expect(units.filter((u) => u.toLowerCase() === "galon")).toHaveLength(1);
    expect(units).toContain("tray");
  });

  it("memecahkan nilai input ke opsi kanonis yang sudah ada bila cocok case-insensitive", () => {
    expect(
      resolveCanonicalOption("  minuman ", STANDARD_PRODUCT_CATEGORIES, "category"),
    ).toBe("Minuman");
    expect(
      resolveCanonicalOption("frozen food", STANDARD_PRODUCT_CATEGORIES, "category"),
    ).toBe("Frozen Food");
    expect(
      resolveCanonicalOption("BUNGKUS", STANDARD_PRODUCT_UNITS, "unit"),
    ).toBe("bungkus");
    expect(
      resolveCanonicalOption("Galon", STANDARD_PRODUCT_UNITS, "unit"),
    ).toBe("galon");
  });

  it("menjaga formula daftar Excel di bawah batas 255 karakter", () => {
    expect(`"${STANDARD_PRODUCT_CATEGORIES.join(",")}"`.length).toBeLessThan(255);
    expect(`"${STANDARD_PRODUCT_UNITS.join(",")}"`.length).toBeLessThan(255);
  });
});
