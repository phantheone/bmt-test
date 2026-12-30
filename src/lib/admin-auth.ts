import crypto from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "bmt_admin_session";

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function getAdminPin(): string {
  const pin = process.env.ADMIN_PIN?.trim();
  if (pin) return pin;
  return isProduction() ? "" : "2026";
}

function getSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (secret) return secret;
  if (isProduction()) return null;

  const pin = getAdminPin();
  if (!pin) return null;
  return crypto
    .createHash("sha256")
    .update(`bmt-lifeprint-admin:${pin}`)
    .digest("hex");
}

/** Production requires an explicitly configured, non-default PIN and a strong session secret. */
export function isAdminConfigured(): boolean {
  const pin = getAdminPin();
  const secret = getSessionSecret();
  if (!pin || !secret) return false;
  if (isProduction()) {
    if (pin.length < 6 || pin === "2026") return false;
    if (secret.length < 32) return false;
  }
  return true;
}

export function verifyAdminPin(inputPin: string): boolean {
  if (!isAdminConfigured()) return false;
  const expected = getAdminPin();
  const a = Buffer.from(inputPin.trim(), "utf8");
  const b = Buffer.from(expected.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createAdminSessionToken(): string {
  const secret = getSessionSecret();
  if (!secret) throw new Error("ADMIN_NOT_CONFIGURED");

  const payload = JSON.stringify({
    role: "admin",
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  });
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const secret = getSessionSecret();
  if (!secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === "admin" && typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}
