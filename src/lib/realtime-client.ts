"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

/**
 * Browser-safe Supabase client (anon key only) used exclusively for Realtime
 * change notifications. It never reads bookings directly.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  if (!browserClient) {
    browserClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 2 } },
    });
  }
  return browserClient;
}

export interface SlotUpdateSignal {
  id?: number;
  event_type?: string;
  booking_date?: string | null;
  start_slot?: string | null;
  slot_time?: string | null;
  created_at?: string;
}

/**
 * Subscribes to INSERT events on the PII-free `slot_updates` signal table.
 * Returns an unsubscribe function (no-op when Supabase env vars are absent,
 * e.g. local demo mode — polling + focus refetch still keep data fresh).
 */
export function subscribeToSlotUpdates(
  onChange: (signal: SlotUpdateSignal) => void,
  onStatus?: (status: string) => void
): () => void {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return () => {};

  const channel = supabase
    .channel("bmt-slot-updates")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "slot_updates" },
      (payload) => {
        onChange((payload.new ?? {}) as SlotUpdateSignal);
      }
    )
    .subscribe((status) => {
      onStatus?.(status);
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
