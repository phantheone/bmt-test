import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  isAdminAuthenticated,
  isAdminConfigured,
  verifyAdminPin,
} from "@/lib/admin-auth";
import {
  getAdminDashboardSnapshot,
  NO_STORE_HEADERS,
  type AdminDashboardSnapshot,
} from "@/lib/admin-dashboard";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  pin: z.string().min(1, "Enter admin PIN"),
});

// Best-effort PIN brute-force throttle (per serverless instance).
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

function clearRateLimit(key: string) {
  attempts.delete(key);
}

function demoHintEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  const configured = isAdminConfigured();
  const demoHint = demoHintEnabled();

  if (!authenticated) {
    return NextResponse.json(
      { authenticated: false, configured, demoHint },
      { headers: NO_STORE_HEADERS }
    );
  }

  // Authenticated: include the dashboard snapshot in this same response so
  // loading /admin (or refreshing it) is a single round trip.
  let dashboard: AdminDashboardSnapshot | null = null;
  try {
    dashboard = await getAdminDashboardSnapshot();
  } catch (error) {
    console.error("GET /api/admin/login snapshot error:", error);
  }

  return NextResponse.json(
    { authenticated: true, configured, demoHint, dashboard },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  try {
    if (!isAdminConfigured()) {
      return NextResponse.json(
        {
          error:
            "Admin access is not configured on this deployment. Set ADMIN_PIN (6+ digits) and ADMIN_SESSION_SECRET (32+ characters) in Vercel.",
          code: "ADMIN_NOT_CONFIGURED",
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const clientKey =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "local";
    if (isRateLimited(clientKey)) {
      return NextResponse.json(
        { error: "Too many attempts. Try again in a few minutes." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter your PIN" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!verifyAdminPin(parsed.data.pin)) {
      return NextResponse.json(
        { error: "Incorrect PIN" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    clearRateLimit(clientKey);
    const token = createAdminSessionToken();

    // Fetch the dashboard snapshot once, here, so the client unlocks in one
    // round trip instead of waiting for POST /login and then GET /bookings.
    let dashboard: AdminDashboardSnapshot | null = null;
    try {
      dashboard = await getAdminDashboardSnapshot();
    } catch (error) {
      console.error("POST /api/admin/login snapshot error:", error);
    }

    const response = NextResponse.json(
      { authenticated: true, dashboard },
      { headers: NO_STORE_HEADERS }
    );
    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch (error) {
    console.error("POST /api/admin/login error:", error);
    return NextResponse.json(
      { error: "Login failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false }, { headers: NO_STORE_HEADERS });
  response.cookies.delete(ADMIN_COOKIE_NAME);
  return response;
}
