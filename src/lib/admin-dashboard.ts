import { getIntegrationStatus, isLiveMode } from "./config";
import { listAllBookingsAndBlocks } from "./store";
import { getISTNow } from "./time";
import type { BlockedSlotRecord, BookingRecord } from "./types";

export interface AdminDashboardSnapshot {
  mode: "live" | "demo";
  integrations: ReturnType<typeof getIntegrationStatus>;
  todayIST: string;
  bookings: BookingRecord[];
  blockedSlots: BlockedSlotRecord[];
}

export const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

/**
 * Single snapshot shared by /api/admin/bookings and /api/admin/login so the
 * dashboard can unlock with one round trip instead of login -> fetch bookings.
 */
export async function getAdminDashboardSnapshot(): Promise<AdminDashboardSnapshot> {
  const { bookings, blockedSlots } = await listAllBookingsAndBlocks();
  return {
    mode: isLiveMode() ? "live" : "demo",
    integrations: getIntegrationStatus(),
    todayIST: getISTNow().dateStr,
    bookings,
    blockedSlots,
  };
}
