import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  History,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { AdjustmentHistoryPanel } from "../components/stock/AdjustmentHistoryPanel";
import { ApprovalQueueView } from "../components/stock/ApprovalQueueView";
import { MassOpnameView } from "../components/stock/MassOpnameView";
import { StockAdjustDrawer } from "../components/stock/StockAdjustDrawer";
import { StockCatalogTable } from "../components/stock/StockCatalogTable";
import { useAuth } from "../context/AuthContext";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner";
import { ipc } from "../services/ipc";
import type {
  AdjustmentType,
  Product,
  StockAdjustment,
  StockAdjustmentRequest,
} from "../types/domain";
import { playErrorBeep, playScanSuccessBeep } from "../utils/sound";
import {
  DEFAULT_STOCK_APPROVAL_THRESHOLDS,
  findExactProductByCode,
  type StockApprovalThresholds,
} from "../utils/stockAdjustment";

type StockTab = "STOCK_LIST" | "HISTORY" | "MASS_OPNAME" | "APPROVALS";

interface DrawerState {
  product: Product;
  initialType: AdjustmentType;
}

export const StockAdjustmentPage: React.FC = () => {
  const { user, isAdmin, canViewCostPrice } = useAuth();
  const [activeTab, setActiveTab] = useState<StockTab>("STOCK_LIST");

  const [products, setProducts] = useState<Product[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [pendingRequests, setPendingRequests] = useState<
    StockAdjustmentRequest[]
  >([]);
  const [thresholds, setThresholds] = useState<StockApprovalThresholds>(
    DEFAULT_STOCK_APPROVAL_THRESHOLDS,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [approvalModalOpen, setApprovalModalOpen] = useState<boolean>(false);

  const [drawerState, setDrawerState] = useState<DrawerState | null>(null);
  const [recentlyUpdatedProductId, setRecentlyUpdatedProductId] = useState<
    string | null
  >(null);
  const highlightTimerRef = useRef<number | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "warning";
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodList, adjList, reqList, settings] = await Promise.all([
        ipc.listProducts({ only_active: true }),
        ipc.listStockAdjustments(null),
        ipc.listStockAdjustmentRequests("PENDING").catch(() => []),
        ipc.getStoreSettings().catch(() => null),
      ]);
      setProducts(prodList);
      setAdjustments(adjList);
      setPendingRequests(reqList);
      if (settings) {
        setThresholds({
          amountThreshold: settings.stock_approval_amount_threshold,
          percentThreshold: settings.stock_approval_percent_threshold,
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, [loadData]);

  const openAdjustDrawer = useCallback(
    (product: Product, initialType: AdjustmentType) => {
      setFeedback(null);
      setDrawerState({ product, initialType });
    },
    [],
  );

  const handleAdjustProductById = useCallback(
    (productId: string) => {
      const found = products.find((p) => p.id === productId);
      if (found) {
        openAdjustDrawer(found, "CORRECTION");
      } else {
        setFeedback({
          type: "warning",
          message: "Produk tersebut sudah nonaktif atau tidak ditemukan di katalog aktif.",
        });
      }
    },
    [products, openAdjustDrawer],
  );

  const handleDrawerSaved = useCallback(
    (outcome: {
      type: "success" | "warning";
      message: string;
      productId: string;
    }) => {
      setDrawerState(null);
      setFeedback({ type: outcome.type, message: outcome.message });
      setRecentlyUpdatedProductId(outcome.productId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setRecentlyUpdatedProductId(null);
      }, 4500);
      void loadData();
    },
    [loadData],
  );

  // Global USB Barcode Scanner pada tab Penyesuaian Stok (saat laci & modal tertutup)
  useBarcodeScanner({
    enabled:
      activeTab === "STOCK_LIST" &&
      drawerState === null &&
      !approvalModalOpen,
    onScan: (barcode) => {
      const localMatch = findExactProductByCode(products, barcode);
      if (localMatch) {
        playScanSuccessBeep();
        openAdjustDrawer(localMatch, "RESTOCK");
        return;
      }

      void ipc
        .findProductByCode(barcode)
        .then((remoteMatch) => {
          playScanSuccessBeep();
          setProducts((prev) =>
            prev.some((p) => p.id === remoteMatch.id)
              ? prev
              : [remoteMatch, ...prev],
          );
          openAdjustDrawer(remoteMatch, "RESTOCK");
        })
        .catch(() => {
          playErrorBeep();
          setFeedback({
            type: "error",
            message: `Barcode "${barcode}" tidak ditemukan pada katalog produk aktif.`,
          });
        });
    },
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-zinc-100/70 space-y-5">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-zinc-900 tracking-tight">
            Penyesuaian Stok
          </h1>
          <p className="text-xs text-zinc-600 mt-0.5">
            Kelola barang masuk, catat barang rusak atau hilang, samakan stok rak, dan pantau riwayat perubahan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 active:bg-zinc-100 active:scale-[0.98] text-xs font-bold text-zinc-700 shadow-2xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Muat Ulang
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : feedback.type === "warning"
                ? "bg-amber-50 border-amber-200 text-amber-950"
                : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {feedback.type === "warning" ? (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            ) : feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Menu penyesuaian stok"
        className="inline-flex flex-wrap items-center gap-1 bg-white p-1.5 rounded-xl border border-zinc-200 shadow-2xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "STOCK_LIST"}
          onClick={() => setActiveTab("STOCK_LIST")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "STOCK_LIST"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          Penyesuaian Stok
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "HISTORY"}
          onClick={() => setActiveTab("HISTORY")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "HISTORY"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <History className="w-4 h-4" />
          Riwayat Perubahan
          {adjustments.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold tabular-nums ${
                activeTab === "HISTORY"
                  ? "bg-white/20 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {adjustments.length}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "MASS_OPNAME"}
          onClick={() => setActiveTab("MASS_OPNAME")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "MASS_OPNAME"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Stok Opname Massal
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "APPROVALS"}
          onClick={() => setActiveTab("APPROVALS")}
          className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === "APPROVALS"
              ? "bg-action text-white shadow-xs"
              : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Menunggu Persetujuan
          {pendingRequests.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold tabular-nums ${
                activeTab === "APPROVALS"
                  ? "bg-white/20 text-white"
                  : "bg-rose-600 text-white"
              }`}
            >
              {pendingRequests.length}
            </span>
          )}
        </button>
      </div>

      {/* Konten Tab Aktif (Seluruhnya Penuh Lebar) */}
      {activeTab === "STOCK_LIST" && (
        <StockCatalogTable
          products={products}
          loading={loading}
          recentlyUpdatedProductId={recentlyUpdatedProductId}
          onOpenAdjust={openAdjustDrawer}
        />
      )}

      {activeTab === "HISTORY" && (
        <AdjustmentHistoryPanel
          adjustments={adjustments}
          loading={loading}
          onAdjustProductById={handleAdjustProductById}
        />
      )}

      {activeTab === "MASS_OPNAME" && (
        <MassOpnameView
          products={products}
          onSessionCommitted={() => void loadData()}
        />
      )}

      {activeTab === "APPROVALS" && (
        <ApprovalQueueView
          requests={pendingRequests}
          isAdmin={isAdmin}
          thresholds={thresholds}
          onModalOpenChange={setApprovalModalOpen}
          onResolved={(message) => {
            setFeedback({ type: "success", message });
            void loadData();
          }}
        />
      )}

      {/* Laci Samping Ubah Stok */}
      <StockAdjustDrawer
        product={drawerState?.product ?? null}
        initialType={drawerState?.initialType ?? "RESTOCK"}
        userRole={user?.role}
        canViewCostPrice={canViewCostPrice}
        thresholds={thresholds}
        onClose={() => setDrawerState(null)}
        onSaved={handleDrawerSaved}
      />
    </div>
  );
};
