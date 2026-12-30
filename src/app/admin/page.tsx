import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getLocalAssetStatus } from "@/lib/assets";

export const dynamic = "force-dynamic";

// Staff-only page: never linked from the public site, and kept out of search
// engine indexes.
export const metadata: Metadata = {
  title: "BMT Lifeprint — Staff Access",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  const { hasLogo } = getLocalAssetStatus();
  return <AdminDashboard hasLogo={hasLogo} />;
}
