# BMT Lifeprint — Post-Deployment Upgrade (Review Copy)

This folder (`bmt-lifeprint-proposal`) contains the proposed upgrade. The deployed
folder (`bmt-lifeprint-vercel`) was **not touched**. Service prices, slot durations,
and cut-off times were **not changed**.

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
  subscribes to INSERTs on `slot_updates`.
- **New `src/hooks/use-slot-sync.ts`** — shared hook used by both the public booking
  page and `/admin`:
  - instant Supabase Realtime events (debounced 300–350 ms so a hold + update does
    one refresh),
  - refetch on tab focus, visibility change, reconnect, and `pageshow` (covers mobile
    browsers returning from background),
  - light polling fallback while visible (20 s public page, 15 s admin).
- **`BookingStudio.tsx`** — subscribes to sync; silent background refreshes no longer
  flash loading states; stale responses are discarded; sync pauses while the checkout
  modal is open so a customer's own hold does not clear their selected slot.
- **`AdminDashboard.tsx`** — subscribes to sync; background refreshes never overwrite
  in-flight optimistic actions.
- Without the SQL file the app still works (focus refresh + polling), but instant
  cross-device updates need `supabase/realtime.sql` to be run once in Supabase.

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

### 6. Docs & readiness check
- `README.md` documents live sync, one-step admin login, optimistic controls, the new
  files, and the `supabase/realtime.sql` step.
- `scripts/check-supabase.mjs` (`npm run db:check`) now checks for `slot_updates` and
  prints the exact next step if the realtime SQL has not been run yet.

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
| `src/components/AdminDashboard.tsx` | modified |
| `src/components/BookingPass.tsx` | modified (copy only) |
| `scripts/check-supabase.mjs` | modified |
| `README.md` | modified |
| `UPGRADE_NOTES.md` | new (this file) |

## How to review

1. Open `bmt-lifeprint-proposal` in your editor and read this file plus the changed
   files above. `src/components/BookingStudio.tsx`, `AdminDashboard.tsx`, and
   `BookingPass.tsx` hold most of the UI changes.
2. To see a line-by-line diff against your last commit, open a terminal in the
   proposal folder and run (Git is not on PATH on this PC, so use the full path):

   ```powershell
   & "C:\Program Files\Git\cmd\git.exe" diff --staged
   ```

   (All changes are already staged in the proposal folder's own git repo; nothing was
   committed or pushed.)
3. Optional local check:

   ```powershell
   $env:PATH = "C:\Program Files\nodejs;" + $env:PATH
   npm install
   npm run lint
   npx tsc --noEmit
   npm run build
   ```

## How to apply (beginner steps)

The deployed folder and this proposal share the same git history. The easiest route
is to copy the changed files into your deployed project, then commit and push so
Vercel redeploys automatically.

1. In Supabase: **SQL Editor → New query**, paste the contents of
   `bmt-lifeprint-proposal/supabase/realtime.sql`, and click **Run**. It is safe to
   run more than once. (This enables instant realtime sync; without it the app still
   falls back to focus refresh + polling.)
2. Copy these files from `bmt-lifeprint-proposal` into `bmt-lifeprint-vercel`,
   keeping the same folder structure:
   - `supabase\realtime.sql`
   - `src\lib\realtime-client.ts`
   - `src\lib\admin-dashboard.ts`
   - `src\hooks\use-slot-sync.ts`
   - `src\app\api\admin\login\route.ts`
   - `src\app\api\admin\bookings\route.ts`
   - `src\app\api\bookings\route.ts`
   - `src\lib\store.ts`
   - `src\components\BookingStudio.tsx`
   - `src\components\AdminDashboard.tsx`
   - `src\components\BookingPass.tsx`
   - `scripts\check-supabase.mjs`
   - `README.md`
   - `UPGRADE_NOTES.md` (optional)
3. In `bmt-lifeprint-vercel`, verify then commit and push:

   ```powershell
   $git = "C:\Program Files\Git\cmd\git.exe"
   & $git status
   & $git add -A
   & $git commit -m "Add realtime slot sync, faster admin login, optimistic controls, clean booking copy"
   & $git push
   ```

   (If `git push` asks you to sign in, sign in with the GitHub account that owns
   `phantheone/bmt-test`.)
4. Vercel will automatically build and deploy the new commit. When it finishes:
   - Open the site on two devices (e.g. phone + laptop). Block a slot in `/admin`
     on one; it should disappear on the other within a second or two, with no refresh.
   - Run `npm run db:check` locally to confirm all checks pass (including the realtime
     signal table).
   - On `/admin`, the PIN unlock should land straight on the loaded dashboard, and
     Walk-in Now / slot chips / Emergency Close Today should respond immediately.

## Verification already done in the proposal folder
- `npm run lint`, `npx tsc --noEmit`, `npm run build` all pass.
- Against the live Supabase project (with temporary test rows, deleted afterward):
  - admin login returns `authenticated: true` + full dashboard snapshot in one
    response (cold start ~2.3 s, warm ~0.4 s);
  - authenticated `GET /api/admin/login` returns session + snapshot;
  - month availability returns the correct 31 days for `2027-01`;
  - block add is idempotent, blocks the slot, full-day block sets
    `fullDayBlocked: true`, and delete removes both.
- `npm run db:check` correctly reports the missing `slot_updates` table with the
  exact next step until `supabase/realtime.sql` is run.
