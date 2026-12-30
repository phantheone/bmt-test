import { NextResponse } from "next/server";
import { isRazorpayLiveConfigured } from "./config";

/**
 * Deployment safety check for public booking/payment APIs.
 * In production the app must be configured with Supabase + Razorpay; it must
 * never silently fall back to the in-memory demo store or simulated checkout.
 */
export function getPublicProductionConfigIssues(): string[] {
  if (process.env.NODE_ENV !== "production") return [];

  const issues: string[] = [];
  if (process.env.NEXT_PUBLIC_APP_MODE !== "live") {
    issues.push("NEXT_PUBLIC_APP_MODE must be set to live");
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    issues.push("NEXT_PUBLIC_SUPABASE_URL is missing");
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) {
    issues.push("NEXT_PUBLIC_SUPABASE_ANON_KEY is missing");
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    issues.push("SUPABASE_SERVICE_ROLE_KEY is missing");
  }
  if (!isRazorpayLiveConfigured()) {
    issues.push("Razorpay key ID/secret are missing");
  }
  return issues;
}

export function publicConfigErrorResponse(): NextResponse | null {
  const issues = getPublicProductionConfigIssues();
  if (issues.length === 0) return null;

  console.error("[bmt-lifeprint] Production configuration incomplete:", issues.join("; "));
  return NextResponse.json(
    {
      error:
        "This booking service is not fully configured for production yet. Please contact BMT Lifeprint.",
      code: "PRODUCTION_CONFIG_MISSING",
    },
    { status: 503 }
  );
}
