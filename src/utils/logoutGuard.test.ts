import { describe, expect, it } from "vitest";
import type { CashierShift, User } from "../types/domain";
import { getBlockingShiftForLogout } from "./logoutGuard";

const cashierUser: User = {
  id: "user-cashier-1",
  username: "kasir1",
  full_name: "Siti Kasir",
  role: "CASHIER",
  is_active: true,
  has_pin: false,
  created_at: "2026-11-29T08:00:00Z",
  updated_at: "2026-11-29T08:00:00Z",
};

const adminUser: User = {
  id: "user-admin-1",
  username: "admin",
  full_name: "Admin Utama",
  role: "ADMIN",
  is_active: true,
  has_pin: true,
  created_at: "2026-11-29T08:00:00Z",
  updated_at: "2026-11-29T08:00:00Z",
};

const openCashierShift: CashierShift = {
  id: "shift-1",
  terminal_name: "Kasir 1",
  cashier_id: cashierUser.id,
  cashier_name_snapshot: cashierUser.full_name,
  opened_at: "2026-11-29T08:05:00Z",
  closed_at: null,
  opening_float: 100_000,
  cash_sales_total: 0,
  cash_in_total: 0,
  cash_out_total: 0,
  expected_closing_cash: null,
  actual_closing_cash: null,
  cash_discrepancy: null,
  status: "OPEN",
  notes: null,
  created_at: "2026-11-29T08:05:00Z",
  updated_at: "2026-11-29T08:05:00Z",
};

describe("logoutGuard — blokir logout saat shift milik sendiri masih aktif", () => {
  it("memblokir logout kasir jika shift miliknya masih OPEN", () => {
    expect(getBlockingShiftForLogout(cashierUser, openCashierShift)).toEqual(
      openCashierShift,
    );
  });

  it("memblokir logout admin jika shift miliknya sendiri masih OPEN", () => {
    const adminShift: CashierShift = {
      ...openCashierShift,
      id: "shift-admin",
      cashier_id: adminUser.id,
      cashier_name_snapshot: adminUser.full_name,
    };
    expect(getBlockingShiftForLogout(adminUser, adminShift)).toEqual(adminShift);
  });

  it("mengizinkan admin logout jika shift OPEN di terminal adalah milik kasir lain", () => {
    expect(getBlockingShiftForLogout(adminUser, openCashierShift)).toBeNull();
  });

  it("mengizinkan logout jika shift sudah CLOSED atau tidak ada shift aktif", () => {
    expect(
      getBlockingShiftForLogout(cashierUser, {
        ...openCashierShift,
        status: "CLOSED",
      }),
    ).toBeNull();
    expect(getBlockingShiftForLogout(cashierUser, null)).toBeNull();
    expect(getBlockingShiftForLogout(null, openCashierShift)).toBeNull();
  });
});
