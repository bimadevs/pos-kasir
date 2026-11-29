import type {
  AdjustmentType,
  Product,
  StockAdjustment,
  UserRole,
} from "../types/domain";

export interface AdjustmentMeta {
  type: AdjustmentType;
  label: string;
  shortLabel: string;
  description: string;
  quantityLabel: string;
  notePlaceholder: string;
  quickReasons: readonly string[];
  signLabel: "+" | "-" | "=";
  tone: "positive" | "negative" | "neutral";
}

export const ADJUSTMENT_TYPES: readonly AdjustmentType[] = [
  "RESTOCK",
  "DAMAGE",
  "LOSS",
  "CORRECTION",
] as const;

export const ADJUSTMENT_META: Record<AdjustmentType, AdjustmentMeta> = {
  RESTOCK: {
    type: "RESTOCK",
    label: "Barang Masuk",
    shortLabel: "Masuk",
    description: "Tambah stok dari supplier atau gudang",
    quantityLabel: "Jumlah masuk",
    notePlaceholder: "Contoh: Nota supplier PT Indofood #8821",
    quickReasons: ["Kulakan supplier", "Restock gudang", "Bonus supplier"],
    signLabel: "+",
    tone: "positive",
  },
  DAMAGE: {
    type: "DAMAGE",
    label: "Barang Rusak",
    shortLabel: "Rusak",
    description: "Kurangi barang pecah, bocor, atau kedaluwarsa",
    quantityLabel: "Jumlah rusak",
    notePlaceholder: "Contoh: Kemasan bocor di rak minuman",
    quickReasons: ["Kemasan rusak", "Kedaluwarsa", "Cacat pabrik"],
    signLabel: "-",
    tone: "negative",
  },
  LOSS: {
    type: "LOSS",
    label: "Barang Hilang",
    shortLabel: "Hilang",
    description: "Catat selisih kurang atau barang hilang di toko",
    quantityLabel: "Jumlah hilang",
    notePlaceholder: "Contoh: Selisih cek rak sore",
    quickReasons: ["Selisih rak", "Hilang di toko", "Salah hitung sebelumnya"],
    signLabel: "-",
    tone: "negative",
  },
  CORRECTION: {
    type: "CORRECTION",
    label: "Set Stok Fisik",
    shortLabel: "Koreksi",
    description: "Samakan stok sistem dengan hitungan asli di rak",
    quantityLabel: "Stok fisik di rak",
    notePlaceholder: "Contoh: Hasil cek fisik rak pagi",
    quickReasons: ["Hasil cek fisik rak", "Koreksi salah input", "Penyesuaian opname"],
    signLabel: "=",
    tone: "neutral",
  },
};

export interface StockApprovalThresholds {
  amountThreshold: number;
  percentThreshold: number;
}

export const DEFAULT_STOCK_APPROVAL_THRESHOLDS: StockApprovalThresholds = {
  amountThreshold: 100_000,
  percentThreshold: 10,
};

export interface AdjustmentPreview {
  stockBefore: number;
  stockAfter: number;
  signedDelta: number;
  requestQuantity: number;
  estimatedCostValue: number;
  discrepancyPercent: number;
  isValid: boolean;
  errorMessage: string | null;
}

export function computeAdjustmentPreview(
  product: Pick<Product, "stock" | "cost_price" | "unit"> | null,
  type: AdjustmentType,
  rawInput: string,
): AdjustmentPreview {
  const stockBefore = product ? product.stock : 0;
  const costPrice = product ? product.cost_price : 0;
  const unit = product ? product.unit : "unit";

  if (!product) {
    return {
      stockBefore: 0,
      stockAfter: 0,
      signedDelta: 0,
      requestQuantity: 0,
      estimatedCostValue: 0,
      discrepancyPercent: 0,
      isValid: false,
      errorMessage: null,
    };
  }

  const trimmed = rawInput.trim();
  if (trimmed === "") {
    return {
      stockBefore,
      stockAfter: stockBefore,
      signedDelta: 0,
      requestQuantity: 0,
      estimatedCostValue: 0,
      discrepancyPercent: 0,
      isValid: false,
      errorMessage: null,
    };
  }

  if (!/^-?\d+$/.test(trimmed)) {
    return {
      stockBefore,
      stockAfter: stockBefore,
      signedDelta: 0,
      requestQuantity: 0,
      estimatedCostValue: 0,
      discrepancyPercent: 0,
      isValid: false,
      errorMessage: "Masukkan angka bulat yang valid.",
    };
  }

  const parsed = parseInt(trimmed, 10);

  let signedDelta = 0;
  let stockAfter = stockBefore;
  let requestQuantity = parsed;
  let isValid = true;
  let errorMessage: string | null = null;

  if (type === "RESTOCK") {
    if (parsed <= 0) {
      isValid = false;
      errorMessage = "Jumlah barang masuk harus lebih dari 0.";
    } else {
      signedDelta = parsed;
      stockAfter = stockBefore + parsed;
      requestQuantity = parsed;
    }
  } else if (type === "DAMAGE" || type === "LOSS") {
    if (parsed <= 0) {
      isValid = false;
      errorMessage = "Jumlah pengurangan harus lebih dari 0.";
    } else {
      signedDelta = -parsed;
      stockAfter = stockBefore - parsed;
      requestQuantity = parsed;
      if (stockAfter < 0) {
        isValid = false;
        errorMessage = `Melebihi stok tersedia (maks. ${stockBefore} ${unit}).`;
      }
    }
  } else {
    // CORRECTION: backend mengharapkan stok fisik aktual (>= 0)
    if (parsed < 0) {
      isValid = false;
      errorMessage = "Stok fisik tidak boleh kurang dari 0.";
    } else {
      requestQuantity = parsed;
      stockAfter = parsed;
      signedDelta = parsed - stockBefore;
      if (signedDelta === 0) {
        isValid = false;
        errorMessage = "Stok fisik sama dengan stok sistem — belum ada perubahan.";
      }
    }
  }

  const discrepancyQty = Math.abs(signedDelta);
  const estimatedCostValue = discrepancyQty * costPrice;
  const discrepancyPercent =
    stockBefore > 0
      ? Math.floor((discrepancyQty * 100) / stockBefore)
      : discrepancyQty > 0
        ? 100
        : 0;

  return {
    stockBefore,
    stockAfter,
    signedDelta,
    requestQuantity,
    estimatedCostValue,
    discrepancyPercent,
    isValid,
    errorMessage,
  };
}

export function willRequireAdminApproval(
  role: UserRole | undefined,
  preview: AdjustmentPreview,
  thresholds: StockApprovalThresholds,
): boolean {
  if (role !== "STOCK" || !preview.isValid) {
    return false;
  }
  return (
    preview.estimatedCostValue >= thresholds.amountThreshold ||
    preview.discrepancyPercent >= thresholds.percentThreshold
  );
}

export function findExactProductByCode(
  products: readonly Product[],
  rawCode: string,
): Product | null {
  const code = rawCode.trim().toLowerCase();
  if (!code) return null;
  return (
    products.find(
      (p) =>
        (p.barcode && p.barcode.trim().toLowerCase() === code) ||
        p.sku.trim().toLowerCase() === code,
    ) ?? null
  );
}

export function filterProductsForStockSearch(
  products: readonly Product[],
  rawQuery: string,
  limit = 12,
): Product[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return products.slice(0, limit);
  }

  const exact: Product[] = [];
  const startsWith: Product[] = [];
  const contains: Product[] = [];

  for (const product of products) {
    const sku = product.sku.toLowerCase();
    const barcode = (product.barcode ?? "").toLowerCase();
    const name = product.name.toLowerCase();
    const category = product.category_name.toLowerCase();

    if (barcode === query || sku === query) {
      exact.push(product);
    } else if (
      name.startsWith(query) ||
      sku.startsWith(query) ||
      barcode.startsWith(query)
    ) {
      startsWith.push(product);
    } else if (
      name.includes(query) ||
      sku.includes(query) ||
      barcode.includes(query) ||
      category.includes(query)
    ) {
      contains.push(product);
    }
  }

  return [...exact, ...startsWith, ...contains].slice(0, limit);
}

export function filterStockAdjustments(
  adjustments: readonly StockAdjustment[],
  options: {
    query: string;
    type: AdjustmentType | "ALL";
    productId: string | null;
  },
): StockAdjustment[] {
  const query = options.query.trim().toLowerCase();
  return adjustments.filter((adj) => {
    if (options.type !== "ALL" && adj.adjustment_type !== options.type) {
      return false;
    }
    if (options.productId && adj.product_id !== options.productId) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      adj.product_name.toLowerCase().includes(query) ||
      adj.product_sku.toLowerCase().includes(query) ||
      adj.note.toLowerCase().includes(query) ||
      adj.user_name.toLowerCase().includes(query)
    );
  });
}

export function isValidAdminPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export type StockStatusFilter = "ALL" | "OUT" | "LOW";
export type StockSortOption = "NAME_ASC" | "STOCK_ASC" | "STOCK_DESC";

export function extractProductCategories(
  products: readonly Product[],
): string[] {
  const set = new Set<string>();
  for (const product of products) {
    const trimmed = product.category_name.trim();
    if (trimmed) {
      set.add(trimmed);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "id-ID"));
}

export function filterAndSortStockCatalog(
  products: readonly Product[],
  options: {
    query: string;
    status: StockStatusFilter;
    category: string;
    sort: StockSortOption;
  },
): Product[] {
  const q = options.query.trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (options.status === "OUT" && p.stock > 0) return false;
    if (options.status === "LOW" && (p.stock <= 0 || p.stock > 5)) return false;
    if (options.category !== "ALL" && p.category_name !== options.category) {
      return false;
    }
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode && p.barcode.toLowerCase().includes(q)) ||
      p.category_name.toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (options.sort === "STOCK_ASC") {
      if (a.stock !== b.stock) return a.stock - b.stock;
      return a.name.localeCompare(b.name, "id-ID");
    }
    if (options.sort === "STOCK_DESC") {
      if (a.stock !== b.stock) return b.stock - a.stock;
      return a.name.localeCompare(b.name, "id-ID");
    }
    return a.name.localeCompare(b.name, "id-ID");
  });

  return sorted;
}

export interface PaginationResult<T> {
  pageItems: T[];
  safePage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): PaginationResult<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);

  if (total === 0) {
    return {
      pageItems: [],
      safePage: 1,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const startOffset = (safePage - 1) * pageSize;
  const pageItems = items.slice(startOffset, startOffset + pageSize);
  return {
    pageItems,
    safePage,
    totalPages,
    startIndex: startOffset + 1,
    endIndex: startOffset + pageItems.length,
  };
}

export function isNoteRequiredForType(type: AdjustmentType): boolean {
  return type !== "RESTOCK";
}

export function resolveSubmissionNote(
  type: AdjustmentType,
  rawNote: string,
): string {
  const trimmed = rawNote.trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  return type === "RESTOCK" ? "Barang masuk" : ADJUSTMENT_META[type].label;
}
