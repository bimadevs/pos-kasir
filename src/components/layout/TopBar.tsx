import React, { useEffect, useState } from "react";
import {
  BarChart3,
  ClipboardList,
  LogOut,
  Monitor,
  Package,
  Settings,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTerminal } from "../../context/TerminalContext";
import type { AppNavTab } from "../../types/domain";
import { getBlockingShiftForLogout } from "../../utils/logoutGuard";
import { APP_VERSION_LABEL } from "../../version";

interface TopBarProps {
  activeTab: AppNavTab;
  onSelectTab: (tab: AppNavTab) => void;
  onRequestLogout: () => void;
}

interface NavItem {
  id: AppNavTab;
  label: string;
  icon: React.ReactNode;
  visible: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onRequestLogout,
}) => {
  const {
    user,
    isAdmin,
    isStock,
    canAccessPos,
    canManageProducts,
    canAdjustStock,
    canViewReports,
    canManageUsers,
  } = useAuth();
  const { terminalStatus, activeShift } = useTerminal();
  const [clock, setClock] = useState<string>("");
  const ownActiveShift = getBlockingShiftForLogout(user, activeShift);

  useEffect(() => {
    const updateClock = () => {
      setClock(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  const cfg = terminalStatus?.config;
  const isServer = cfg?.terminal_mode === "SERVER";
  const lanConnected = terminalStatus?.lan_connected ?? false;

  const terminalName = cfg?.terminal_name
    ?.replace(/\s*\((?:Server|Client).*?\)/gi, "").trim() || "Terminal";
  const terminalMode = isServer ? "Server" : "Klien";
  const userName = user?.full_name || user?.username;
  const roleLabel = user?.role === "ADMIN" ? "Admin"
    : user?.role === "STOCK" ? "Petugas stok"
    : user?.role === "REPORTER" ? "Petugas laporan"
    : "Kasir";

  const navItems: NavItem[] = [
    {
      id: "POS",
      label: "Kasir",
      icon: <ShoppingCart className="w-4 h-4 shrink-0" />,
      visible: canAccessPos,
    },
    {
      id: "PRODUCTS",
      label: "Produk",
      icon: <Package className="w-4 h-4 shrink-0" />,
      visible: canManageProducts,
    },
    {
      id: "STOCK",
      label: "Stok",
      icon: <ClipboardList className="w-4 h-4 shrink-0" />,
      visible: canAdjustStock,
    },
    {
      id: "REPORTS",
      label: isStock ? "Laporan Stok" : "Laporan",
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
      visible: canViewReports,
    },
    {
      id: "USERS",
      label: "Pengguna",
      icon: <Users className="w-4 h-4 shrink-0" />,
      visible: canManageUsers,
    },
    {
      id: "SETTINGS",
      label: isAdmin ? "Pengaturan" : "Printer",
      icon: <Settings className="w-4 h-4 shrink-0" />,
      visible: true,
    },
  ];

  const visibleTabs = navItems.filter((item) => item.visible);
  const storeName = terminalStatus?.store_name?.trim();
  const showStoreName = storeName && storeName.toLowerCase() !== "mudita mart";

  return (
    <header className="app-topbar bg-brand-900 text-white">
      <div className="topbar-brand flex min-w-0 items-center gap-2.5">
        <img src="/logo-emblem.png" alt="" className="size-8 shrink-0 rounded-lg bg-white/10 object-contain p-0.5" />
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-bold">
            Mudita <span className="text-gold-400">Mart</span>
            {showStoreName && <span className="topbar-store block truncate text-xs font-normal" title={storeName}>{storeName}</span>}
          </div>
          <div className="flex min-w-0 items-center gap-1 text-xs text-emerald-100" title={`${terminalName} (${terminalMode})`}>
            <Monitor className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{terminalName}</span>
            <span className="shrink-0">({terminalMode})</span>
          </div>
        </div>
      </div>

      <nav aria-label="Navigasi utama" className="topbar-nav flex min-w-0 flex-wrap items-center gap-1">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={activeTab === tab.id ? "page" : undefined}
            onClick={() => onSelectTab(tab.id)}
            className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id ? "bg-white text-brand-950" : "text-emerald-50 hover:bg-brand-800"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="topbar-status flex min-w-0 items-center gap-2.5 text-xs">
        <div className="shrink-0 leading-tight">
          <span
            role="status"
            title={lanConnected
              ? (isServer ? `Server LAN aktif di port ${cfg?.server_bind_port}` : `${cfg?.client_target_ip}:${cfg?.client_target_port}`)
              : terminalStatus?.server_error || "Periksa koneksi ke Server Terminal"}
            className={`block font-semibold ${lanConnected ? "text-emerald-50" : "text-rose-200"}`}
          >
            {lanConnected ? "LAN terhubung" : "LAN terputus"}
          </span>
          {canAccessPos && <span className="text-emerald-100">{activeShift ? "Shift aktif" : "Shift belum dibuka"}</span>}
        </div>
        <div className="topbar-clock shrink-0 font-mono tabular-nums text-emerald-100">{clock}</div>
        <div className="min-w-0 border-l border-brand-700 pl-2.5 leading-tight">
          <div className="truncate font-semibold" title={userName}>{userName}</div>
          <div className="whitespace-nowrap text-gold-400">{roleLabel}</div>
        </div>
        <button
          type="button"
          onClick={onRequestLogout}
          title={
            ownActiveShift
              ? "Shift masih aktif — tutup shift terlebih dahulu sebelum keluar"
              : "Keluar dari akun"
          }
          aria-label={
            ownActiveShift
              ? "Keluar dari akun (tutup shift terlebih dahulu)"
              : "Keluar dari akun"
          }
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-emerald-50 hover:bg-rose-800 transition-colors cursor-pointer"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </div>
      <span className="sr-only">Mudita Mart {APP_VERSION_LABEL}</span>
    </header>
  );
};
