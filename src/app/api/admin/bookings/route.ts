import { NextResponse } from "next/server";
import { getAdminDashboardSnapshot, NO_STORE_HEADERS } from "@/lib/admin-dashboard";
import { isAdminAuthenticated } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const snapshot = await getAdminDashboardSnapshot();
    return NextResponse.json(snapshot, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("GET /api/admin/bookings error:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard data" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
