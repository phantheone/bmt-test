# BMT Lifeprint — Post-Deployment Upgrade

This document covers the completed upgrade: real-time slot sync, faster `/admin`
login, optimistic admin controls, clean BookingPass copy, and the post-review polish
(confirmation ticket scroll and a hidden admin entry). The review copy
(`bmt-lifeprint-proposal`) and the deployable project (`bmt-lifeprint-vercel`) are in
sync. Service prices, slot durations, and cut-off times were **not changed**.

## What changed

### 1. Real-time slot sync across devices
- **New `supabase/realtime.sql`** — creates a tiny PII-free `slot_updates` signal table
  with triggers on `bookings` and `blocked_slots`, grants read-only access to
  anonymous browsers, and adds the table to the `supabase_realtime` publication.
  - *Why a signal table instead of subscribing to `bookings` directly?* `bookings`
    holds customer names, WhatsApp numbers, addresses, and photos, and its RLS blocks
    anonymous reads. Subscribing to it from the browser would either leak data or
    return nothing. The signal table only contains table name + date/slot, so it is
    safe for browsers to subscribe to.
- **New `src/lib/realtime-client.ts`** — browser Supabase client (anon key) that only
  subscribes to INSERTs on `slot_updates`. Each subscription uses its own unique
  channel topic (`bmt-slot-updates-<uuid>`), because `@supabase/supabase-js` reuses an
  existing channel with the same topic — a fixed name can hand back a channel that is
  still being torn down and silently stop delivering events.
- **New `src/hooks/use-slot-sync.ts`** — shared hook used by both the public booking
  page and `/admin`:
  - instant Supabase Realtime events (debounced 300–350 ms so a hold + update does
    one refresh),
  - refetch on tab focus, visibility change, reconnect, and `pageshow` (covers mobile
    browsers returning from background),
  - light polling fallback while visible (20 s public page, 15 s admin).
- **`BookingStudio.tsx`** — subscribes to sync; silent background refreshes no longer
  flash loading states; stale responses are discarded. The Realtime subscription is
  kept alive while the checkout modal is open, but the UI refresh is deferred until it
  closes (so a customer's own hold cannot clear the slot being paid for, and events
  that arrive while checkout is open are not lost between unsubscribe and rejoin).
  If a slot is taken just before payment (409), checkout now closes explicitly and the
  booking page shows "That time slot was just taken or blocked. Please pick another
  open time." while availability refreshes.
- **`AdminDashboard.tsx`** — subscribes to sync; background refreshes never overwrite
  in-flight optimistic actions.
- Without the SQL file the app still works (focus refresh + polling), but instant
  cross-device updates need `supabase/realtime.sql` to be run once in Supabase. It is
  already applied in the live Supabase project (`npm run db:check` passes 13/13); keep
  the file for any new Supabase project.

### 2. Faster `/admin` login
- **`POST /api/admin/login`** now verifies the PIN **and returns the full dashboard
  snapshot** in the same response (new shared helper `src/lib/admin-dashboard.ts`).
  Unlocking takes one server round trip instead of login → then fetch bookings.
- **`GET /api/admin/login`** returns the snapshot too when already signed in, so
  opening/refreshing `/admin` is also a single request.
- `AdminDashboard` removed the second `loadData()` after login, added a spinner /
  disabled state to the Unlock button ("Unlocking..."), and auto-focuses the PIN field.
- All API responses now send `Cache-Control: no-store, max-age=0`.

### 3. Instant (optimistic) `/admin` controls
- Walk-in Now, slot chips, Emergency Close Today / Reopen Today, and the manual block
  form update the admin UI **immediately**, then sync with `/api/admin/blocks` in the
  background. On error the change is rolled back and the message (e.g. "slot already
  taken") is shown.
- Only the affected control shows a spinner; other valid controls stay tappable.
- Removed the full `loadData()` refresh after every action.

### 4. Fewer/cheaper database queries
- **`GET /api/bookings?month=...`** now fetches only that month's active bookings and
  blocks (`listBookingsAndBlocksForMonth`) instead of the entire history.
- Admin snapshot queries only `pending` / `confirmed` bookings.
- **`addBlockedSlot`** resolves the default barber once per warm serverless instance
  and does a single atomic `upsert` on the unique `(barber, date, slot)` index
  (idempotent for rapid taps, including full-day blocks with `slot_time = null`).
- **`confirmBooking`** uses a single conditional UPDATE on the happy path; only falls
  back to a SELECT when the hold expired or was already confirmed.

### 5. BookingPass copy rewrite (design unchanged)
- `src/components/BookingPass.tsx` keeps the exact ticket layout, typography, theme
  colors, print styles, and WhatsApp share button, but all wording is now plain
  appointment-confirmation language:
  - Banner: "Booking Confirmed • Payment Received", "Your appointment is confirmed."
  - Ribbon: "APPOINTMENT", shop name, "ID: …"
  - Labels: Service, Date, Time (IST), Booking ID, Customer, Location / Home Visit,
    Style Note, Reference Photos, Summary, Amount Paid.
  - Stub: "Arrive 5 minutes early • Show this confirmation" (or "Be ready 5 minutes
    before your appointment" for home visits).
  - Buttons: "Print Booking", "Share on WhatsApp", "Book another appointment".
  - WhatsApp template: shop name/location, booking ID, service, customer, date,
    time in IST, amount paid, address, reference photo count, arrival instruction.
- Removed: "Admit One", "Call Sheet", "BMT Premiere Cuts", "Official Cut Pass",
  "Now Showing", "Showtime", "Seat / Chair", "Guest", "Director's Note",
  "Reference Look", "Tear Stub", "Admission", "Non-transferable", "Present At".
- Internal code identifiers, CSS variables (`--ticket-*`), and comments were left
  alone so styles and print rules stay identical.

### 6. Follow-up fixes found during TRL 4 testing
- Checkout conflict no longer leaves live sync paused; it closes checkout explicitly,
  shows a clear notice on the booking page, and does not reopen checkout on the next
  slot tap.
- Realtime subscriptions use a unique channel topic and stay connected while checkout
  is open (UI refresh deferred, catch-up refresh on close), so block/reopen events that
  arrive during checkout are not lost.

### 7. Post-review polish
- **Confirmation ticket scrolls into view** — after payment succeeds, the page jumps
  straight to the booking confirmation ticket (`#booking-pass`, instant scroll, 8 px
  offset) instead of staying scrolled down at the Instagram portfolio strip. This is
  important on mobile where the booking page is tall and the sticky CTA is used near
  the bottom.
- **Admin entry hidden from customers** — removed the "Barber" link from the public
  header. `/admin` is not linked anywhere on the public site and now sends
  `noindex, nofollow` with the title "BMT Lifeprint — Staff Access". Staff open
  `/admin` directly and can bookmark it; the PIN gate and API auth are unchanged.
- README test-card note corrected to the Mastercard test card that Razorpay's hosted
  checkout accepts in this account.

## Files

| File | Status |
| --- | --- |
| `supabase/realtime.sql` | new |
| `src/lib/realtime-client.ts` | new |
| `src/lib/admin-dashboard.ts` | new |
| `src/hooks/use-slot-sync.ts` | new |
| `src/app/api/admin/login/route.ts` | modified |
| `src/app/api/admin/bookings/route.ts` | modified |
| `src/app/api/bookings/route.ts` | modified |
| `src/lib/store.ts` | modified |
| `src/components/BookingStudio.tsx` | modified |
| `src/components/BookingPass.tsx` | modified (copy + ticket scroll target) |
| `src/components/ShopHeader.tsx` | modified (admin link removed) |
| `src/app/admin/page.tsx` | modified (`noindex`, staff title) |
| `src/components/AdminDashboard.tsx` | modified |
| `scripts/check-supabase.mjs` | modified |
| `README.md` | modified |
| `UPGRADE_NOTES.md` | new (this file) |
| `VALIDATION_REPORT.md` | new (TRL 4 validation results) |
| `ADMIN_PLAN.md` | new (next-step admin access + dashboard plan) |

## How to review

1. Open `bmt-lifeprint-proposal` in your editor and read this file plus the changed
   files above. `src/components/BookingStudio.tsx`, `AdminDashboard.tsx`,
   `BookingPass.tsx`, and `ShopHeader.tsx` hold most of the UI changes.
2. To see a line-by-line diff against the previous commit (Git is not on PATH on this
   PC, so use the full path):
   - In `bmt-lifeprint-vercel` (already committed locally):

     ```powershell
     & "C:\Program Files\Git\cmd\git.exe" show --stat HEAD
     & "C:\Program Files\Git\cmd\git.exe" show HEAD
     ```

   - In `bmt-lifeprint-proposal` (staged review copy):

     ```powershell
     & "C:\Program Files\Git\cmd\git.exe" diff --cached
     ```

## How to deploy this update

The changes are already applied to `bmt-lifeprint-vercel` and committed locally.
All that remains is to push that commit to GitHub; Vercel will rebuild and redeploy
automatically.

```powershell
$git = "C:\Program Files\Git\cmd\git.exe"
cd "C:\Users\phanl\.gemini\antigravity\scratch\bmt-lifeprint-vercel"
& $git status
& $git log --oneline -3
& $git push
```

If `git push` asks you to sign in, sign in with the GitHub account that owns
`phantheone/bmt-test`.

After Vercel finishes deploying:

1. Open the site and confirm the header has no "Barber" link; the admin page is only
   reachable by opening `/admin` directly.
2. Make a test payment with test card `5267 3181 8797 5449` (future expiry, any CVV,
   OTP `1234` if prompted). After success the confirmation ticket should be in view
   immediately, not the Instagram photos section.
3. Open `/admin` on a phone or laptop, unlock with the real PIN, and check that
   Walk-in Now / Emergency Close Today / block add-remove update instantly.
4. Open the booking page on a second device: blocks and holds should appear there
   within a second or two without refreshing.

## Verification done (TRL 4)

Full results are in **`VALIDATION_REPORT.md`**. Summary:
- `npm run lint`, `npx tsc --noEmit`, `npm run build` all pass.
- 67/68 API/integration checks passed against the live Supabase + Razorpay **test**
  backend (the one non-pass is a note: logout clears the browser cookie but a copied
  token stays valid until its 12 h expiry — stateless cookie; hardening item).
- Browser E2E on a local production build with live env: real Razorpay test checkout
  (Mastercard test card + OTP `1234`) confirmed a booking, BookingPass copy verified,
  admin PIN unlock, optimistic Walk-in Now / Emergency Close Today / add & remove
  block (64–74 ms UI response), rollback on a simulated network failure, and realtime
  sync in both directions (~0.6–2.6 s).
- Post-review checks on a local dev build: public header contains no `/admin` link;
  `/admin` returns `noindex, nofollow`; after scrolling to the bottom of the page
  (scrollY 3836) and confirming payment, the confirmation ticket was immediately at
  the top of the viewport (top 8 px, portfolio strip out of view).
- All temporary test bookings/blocks were deleted; pre-existing rows in the live
  database were not modified.
- `npm run db:check` passes all 13 checks (including `slot_updates` and anon read).
