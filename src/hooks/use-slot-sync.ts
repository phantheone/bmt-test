"use client";

import { useEffect, useRef } from "react";
import { subscribeToSlotUpdates } from "@/lib/realtime-client";

interface UseSlotSyncOptions {
  /** Pause syncing (e.g. while a checkout modal holds the selected slot). */
  enabled?: boolean;
  /** Lightweight fallback poll while the tab is visible. Set 0 to disable. */
  pollMs?: number;
  /** Coalesce bursts of events (e.g. a hold + order update) into one refetch. */
  debounceMs?: number;
}

/**
 * Keeps slot availability fresh across devices:
 *  - Supabase Realtime postgres_changes (instant, when configured)
 *  - refetch on tab focus / visibility change / reconnect
 *  - short polling fallback while the tab is visible
 */
export function useSlotSync(
  onSync: () => void | Promise<void>,
  { enabled = true, pollMs = 20000, debounceMs = 300 }: UseSlotSyncOptions = {}
) {
  const onSyncRef = useRef(onSync);
  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const run = () => {
      timer = null;
      if (cancelled) return;
      void onSyncRef.current();
    };

    const schedule = () => {
      if (cancelled) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, debounceMs);
    };

    const unsubscribe = subscribeToSlotUpdates(schedule);

    const onVisibility = () => {
      if (document.visibilityState === "visible") schedule();
    };
    const onFocus = () => schedule();
    const onOnline = () => schedule();
    const onPageShow = () => schedule();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    window.addEventListener("pageshow", onPageShow);

    const interval =
      pollMs > 0
        ? setInterval(() => {
            if (document.visibilityState === "visible") schedule();
          }, pollMs)
        : null;

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (interval) clearInterval(interval);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [enabled, pollMs, debounceMs]);
}
