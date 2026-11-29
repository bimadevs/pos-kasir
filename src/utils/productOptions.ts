import type { Product } from "../types/domain";

export const STANDARD_PRODUCT_CATEGORIES = [
  "Umum",
  "Makanan",
  "Minuman",
  "Snack",
  "Sembako",
  "Bumbu",
  "Susu",
  "Alat Tulis",
  "Perlengkapan",
  "Perawatan Diri",
  "Obat & Kesehatan",
] as const;

export const STANDARD_PRODUCT_UNITS = [
  "pcs",
  "bungkus",
  "botol",
  "sachet",
  "pak",
  "kotak",
  "kaleng",
  "pouch",
  "dus",
  "renceng",
  "lusin",
  "strip",
  "ikat",
  "sak",
  "kg",
  "gr",
  "liter",
] as const;

export function normalizeCategoryName(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (!collapsed) return "";

  return collapsed
    .split(" ")
    .map((word) => {
      if (word === "&" || word === "/") return word;
      // Pertahankan singkatan singkat 2-3 huruf yang memang diketik kapital (mis. ATK, UHT)
      if (/^[A-Z0-9]{2,3}$/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function normalizeUnitName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function buildCategoryOptions(
  existingProducts: readonly Pick<Product, "category_name">[],
  currentValue?: string,
): string[] {
  const seen = new Set<string>();
  const base: string[] = [];

  for (const standard of STANDARD_PRODUCT_CATEGORIES) {
    seen.add(standard.toLowerCase());
    base.push(standard);
  }

  const extras: string[] = [];
  const register = (raw: string | undefined) => {
    if (!raw) return;
    const normalized = normalizeCategoryName(raw);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    extras.push(normalized);
  };

  for (const product of existingProducts) {
    register(product.category_name);
  }
  register(currentValue);

  extras.sort((a, b) => a.localeCompare(b, "id-ID"));
  return [...base, ...extras];
}

export function buildUnitOptions(
  existingProducts: readonly Pick<Product, "unit">[],
  currentValue?: string,
): string[] {
  const seen = new Set<string>();
  const base: string[] = [];

  for (const standard of STANDARD_PRODUCT_UNITS) {
    seen.add(standard.toLowerCase());
    base.push(standard);
  }

  const extras: string[] = [];
  const register = (raw: string | undefined) => {
    if (!raw) return;
    const normalized = normalizeUnitName(raw);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    extras.push(normalized);
  };

  for (const product of existingProducts) {
    register(product.unit);
  }
  register(currentValue);

  extras.sort((a, b) => a.localeCompare(b, "id-ID"));
  return [...base, ...extras];
}

export function resolveCanonicalOption(
  rawValue: string,
  options: readonly string[],
  mode: "category" | "unit",
): string {
  const normalized =
    mode === "category"
      ? normalizeCategoryName(rawValue)
      : normalizeUnitName(rawValue);
  if (!normalized) return "";

  const existing = options.find(
    (opt) => opt.toLowerCase() === normalized.toLowerCase(),
  );
  return existing ?? normalized;
}
