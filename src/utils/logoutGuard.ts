import type { CashierShift, User } from "../types/domain";

/**
 * Mengembalikan shift aktif yang menghalangi proses logout pengguna saat ini.
 * Berlaku untuk Kasir maupun Admin apabila shift berstatus OPEN tersebut dibuka
 * oleh akun yang sedang login di terminal ini.
 */
export function getBlockingShiftForLogout(
  user: User | null,
  activeShift: CashierShift | null,
): CashierShift | null {
  if (!user || !activeShift) return null;
  if (activeShift.status !== "OPEN") return null;
  if (activeShift.cashier_id !== user.id) return null;
  return activeShift;
}
