# BMT Lifeprint — TRL 4 Validation Report

**Date:** Wed, 30 Dec 2026 (IST)
**Target:** the upgrade in `bmt-lifeprint-proposal` (real-time slot sync, one-step admin
login, optimistic admin controls, clean BookingPass copy, query reductions).
**Environment:** local production build (`next start`) using the real live Supabase
project and Razorpay **test** keys (same values as Vercel `.env.local`, plus a lab-only
admin PIN/session secret because the local file's demo PIN is rejected in production
mode by design). The deployed folder `bmt-lifeprint-vercel` was not modified.
**TRL 4 meaning here:** the integrated system was exercised end-to-end in a
laboratory environment that closely matches production (real database, auth, Realtime,
and payment-gateway test rails), with failures found and corrected.

All temporary bookings and blocks created during this pass were deleted afterwards.
The pre-existing real rows in the live database were **not** changed (a first
booking `BMT-C4B99C` / "yolo" stayed as-is; a separate `BMT-4F7560` / "Nessa" hold
that appeared during the session was also left untouched).

---

## 1. Static checks

| Check | Result |
| --- | --- |
| `npm run lint` | Pass (0 warnings/errors) |
| `npx tsc --noEmit` | Pass |
| `npm run build` (production, live public env) | Pass |
| Client bundle contains Realtime channel code and Supabase URL | Pass |
| `npm run db:check` against live Supabase | 13/13 pass, including `slot_updates` and anon read |

## 2. API / integration checks (68 checks, 67 pass)

Run with an automated script against the local production server (real Supabase
service key for setup/cleanup + public HTTP APIs).

**Passed — availability**
- Month availability `2027-02`: 28 days, `mode=live`, database `supabase`, Razorpay
  `test`, `Cache-Control: no-store`.
- Invalid `serviceId` → 400; Sunday → 0 open slots; weekday → all 12 slots open;
  invalid date falls back safely.

**Passed — validation**
- Short name, invalid phone, invalid calendar date, invalid slot, unknown service,
  home service without address, 4 photos, non-image photo, Sunday hold, insufficient
  window → all 400 with clear messages.
- Phone normalisation (spaces removed → 10 digits).

**Passed — holds and conflicts**
- Valid hold → 201 `pending`, ₹250, 5-minute expiry, `BMT-XXXXXX` reference.
  (Expiry delta ~315 s only because the Windows host clock was ~15 s behind Supabase.)
- Double-hold same slot → 409; 2-slot service occupies both slots; overlapping second
  slot → 409.
- Availability and month summary reflect holds immediately.
- Release hold → `released: true`; second release → `false`; slot open again.

**Passed — Razorpay test mode (server-side)**
- Test order created (`order_…`, amount 80000 paise, INR, key id present,
  `demoAvailable: false`).
- `checkoutMode: "simulated"` is ignored in production (real test order still issued)
  and a simulated verify → **403**.
- Missing/mismatched order, missing signature, invalid signature → 400.
- Valid HMAC signature → confirmed (`razorpayPaymentId` saved); retry is idempotent.
- Order on confirmed booking → 409; order on expired hold → 410; verify on expired
  hold → 410; confirmed booking keeps its slots unavailable.

**Passed — admin API**
- Unauthenticated bookings/blocks → 401; wrong PIN → 401.
- Login → 200 + `authenticated: true` + full dashboard snapshot in **one** POST
  (cookie `HttpOnly`, `SameSite=Lax`).
- Authenticated `GET /api/admin/login` → snapshot; unauthenticated GET reports
  `configured: true`, `demoHint: false`.
- Add block → 201; duplicate add → same id (idempotent upsert); blocked slot cannot be
  held (409); full-day block → `fullDayBlocked: true`, month summary 0 available;
  invalid slot → 400; delete full-day and slot block → both removed; availability
  restored.
- Block changes emit `slot_updates` signals (`INSERT/DELETE`).
- PIN throttle: first 8 wrong attempts → 401, ninth → 429.

**Passed — headers**
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` denies
  camera, API responses `Cache-Control: no-store, max-age=0`.

**Non-pass / known limitation (1)**
- "Old session cookie rejected after logout": `DELETE /api/admin/login` clears the
  browser cookie, but a previously copied token remains valid until its 12-hour
  expiry. This is inherent to the stateless HMAC cookie design (not a regression).
  Hardening option: short-lived tokens + server-side revocation list. For a single
  barber PIN this is low risk, but it is documented for TRL 5.

## 3. Browser end-to-end (local production build, real backend)

| Scenario | Result |
| --- | --- |
| Homepage loads in live mode | `SUPABASE LIVE`, `RAZORPAY TEST MODE`, slots/calendar rendered, no app console errors |
| Theme toggle Dark ↔ Light | DOM attributes and `localStorage` update; works both ways |
| Slot select → checkout modal | Works; invalid phone shows "Please enter a valid 10-digit WhatsApp number." |
| Hold created then "Cancel & release slot immediately" | `DELETE /api/bookings/:id` 200, slot open again, modal closes |
| **Real Razorpay test checkout** | Opened Razorpay Checkout iframe (₹250, BMT Lifeprint). Test card `4111…` was declined by Razorpay as "International cards are not supported" (gateway message, app stayed on payment step). Retried with Mastercard test card `5267 3181 8797 5449`, 12/34, CVV 123 → OTP screen → test OTP `1234` → "Confirming Payment" → `POST /api/razorpay/verify` 200 → **BookingPass shown** |
| BookingPass after real test payment | Banner "BOOKING CONFIRMED • PAYMENT RECEIVED", ribbon "BOOKING CONFIRMATION", labels Service/Date/Time (IST)/Booking ID/Customer/Location/Style Note/Summary/Amount Paid, stub "ARRIVE 5 MINUTES EARLY • SHOW THIS CONFIRMATION", buttons "Print Booking", "Share on WhatsApp", "Book another appointment"; WhatsApp `wa.me` link has clean template (shop, booking ID, service, customer, date, IST time, amount, address, arrival instruction). No cinema/"Admit One"/showtime/Director's Note wording. |
| Slot state after confirmation | 10:00 AM on Mon, 1 Feb 2027 → unavailable (`reason: "booked"`) |
| Console errors during payment | Only Razorpay's own checkout script warnings ("Refused to get unsafe header …") — no app errors |
| `/admin` login screen | PIN field auto-focused, Unlock button disabled until input |
| Wrong PIN | Error shown, stays locked; then correct PIN succeeds |
| Correct PIN unlock (lab PIN) | Single `POST /api/admin/login` 200 → dashboard immediately (1 GET on mount + 1 wrong-PIN POST + 1 successful POST in network log), no `no-store` violations, no console errors other than the expected 401 resource message |
| Session persistence | Reloading `/admin` lands on dashboard with no PIN request (GET returns snapshot) |
| Dashboard snapshot accuracy | Today (1) shows the pre-existing confirmed booking; Upcoming (1) shows the new test booking `BMT-009424` with correct date/time/amount/phone/style note; counters and revenue match |
| Walk-in Now (optimistic) | UI updated in **74 ms** (label moved to next slot, block count 1); `POST /api/admin/blocks` 201 confirmed |
| Reopen slot chip (optimistic) | UI updated in **74 ms**; `DELETE /api/admin/blocks` 200 |
| Emergency: Close Today | UI updated in **65 ms**; customer tab chips changed to Blocked/Closed in **~1.7 s** without refresh; Reopen Today restored open chips in **~2.2 s**; the existing 4:00 PM booking stayed untouched |
| Block Slots / Days form + Remove | Add block → optimistic list entry + POST 201; Remove → optimistic removal + DELETE 200, list count returns to 0 |
| Optimistic rollback on failure | With `fetch` forced to reject for `POST /api/admin/blocks`: chip reverted to open, Walk-in label stayed on 4:45 PM, message "Network error. Please try again." displayed |
| **Realtime: admin → customer** | Admin block/unblock of a slot reflected on an open customer tab in **~0.6–2.6 s**, no refresh |
| **Realtime: customer → admin** | Customer hold → admin showed "Active 5-minute hold" and `ACTIVE 5M HOLDS 1`; cancel → admin reverted to "Open" and holds `0` in **~2.3 s** |
| Slot conflict during checkout | Admin blocks the slot while the customer has checkout open → customer submit gets `POST /api/bookings` **409**, checkout closes, availability and month refresh, message "That time slot was just taken or blocked. Please pick another open time." appears; tapping another slot clears the message and does **not** reopen checkout |
| Logout (Lock) | Returns to PIN screen; `GET /api/admin/bookings` with the old cookie → **401** |
| Page-load trace (home) | 3.3 s reload window: 2 long tasks, **64.7 ms** total blocking time; no app errors |

## 4. Defects found during this pass — fixed in the proposal folder

1. **Checkout conflict left live sync paused (functional).**
   When a 409 happened, the slot refresh cleared `selectedSlot` (unmounting the
   checkout modal) but `checkoutOpen` stayed `true`. `useSlotSync` therefore stayed
   disabled, so the customer tab missed later realtime updates until a focus refresh
   or poll; additionally, the next slot the customer tapped would have re-opened the
   checkout modal immediately. Fixed by closing checkout explicitly in
   `onSlotConflict` and by showing the conflict notice on the booking page.
2. **Realtime channel topic reuse (latent).**
   `src/lib/realtime-client.ts` used a fixed channel name `bmt-slot-updates`.
   `@supabase/realtime-js@2.121.0` returns an existing channel for the same topic, so
   pausing/resuming sync could hand back a channel that was still being removed.
   Fixed with a unique topic per subscription (`bmt-slot-updates-<uuid>`).
3. **Events missed while checkout was open (robustness).**
   `BookingStudio` used to tear down the subscription when checkout opened. It now
   keeps the subscription alive, defers only the UI refresh while checkout/confirmation
   is open, and runs a catch-up refresh once it closes. Verified that a block→conflict→
   reopen sequence ~1 s apart now ends with the customer tab correctly showing the
   slot open.

After the fixes: `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass again,
and the conflict/realtime scenario was re-tested successfully on the rebuilt server.

> **Deployment note:** these follow-up fixes were verified on the rebuilt local
> production server and are now included in the locally committed update to
> `bmt-lifeprint-vercel`. They go live after that commit is pushed and Vercel
> redeploys.

## 4a. Post-review polish checks (local dev build)

| Change | Check | Result |
| --- | --- | --- |
| Admin entry hidden from customers | Public header link list after removing the Barber pill | Only Instagram links remain; no `/admin` href and no "Barber" link |
| Admin page kept out of search | `GET /admin` HTML | `<meta name="robots" content="noindex, nofollow"/>`, title "BMT Lifeprint — Staff Access" |
| Confirmation ticket scroll | Scrolled page to bottom (scrollY **3836**), completed simulated payment in local demo mode | Ticket at `#booking-pass` immediately in view: top **8 px**, portfolio strip not in viewport, no smooth-scroll lag |
| Static checks after polish | `npx tsc --noEmit`, `npm run lint`, `npm run build` | All pass |

## 5. Not covered / limitations

- **Razorpay live money flow** — tested in test mode only; a real live-key payment and
  refund were not performed (should be a deliberate, supervised TRL 5 activity).
- **UPI QR** — the test checkout only offered a scannable QR for UPI, so the UPI path
  was not completed in the browser; card + signature verification were covered both
  server-side and in the browser.
- **Reference-photo upload in browser** — the hidden file input was not driven through
  a real file picker in this pass; photo validation (types, limits, non-image
  rejection) was covered through the API tests. The modal renders and validates the
  other fields in the browser.
- **Lighthouse** — the built-in browser tool in this environment does not support
  Lighthouse; a Chromium trace was captured instead (numbers above).
- **Cross-browser / mobile hardware / poor network** — tested in the in-app Chromium
  only; no device lab, offline/latency throttling, or load/concurrency stress test
  (e.g. two customers racing for the same slot at the same millisecond — the DB
  unique/RPC guard was only exercised sequentially via 409).
- **Automated regression suite** — the checks above were ad-hoc lab scripts, not
  committed tests; codifying them (API + Playwright) is recommended before TRL 5/6.
- **Admin PIN** — production PIN is unknown to the tester; live production login was
  verified with one wrong PIN (401) and configured status. Full admin UI behaviour was
  validated on the local production build using a lab PIN. Never test a real PIN on
  the live site unless intended.
- **Session revocation** — see the one non-pass in section 2.

## 6. Suggested next steps toward TRL 5/6

1. Push the locally committed update in `bmt-lifeprint-vercel` and let Vercel
   redeploy.
2. Repeat the short production smoke test with the real admin PIN on two devices
   (phone + laptop): unlock `/admin` directly (no public link), Walk-in Now,
   Emergency Close Today/Reopen, and a test booking on the live site; confirm the
   ticket scrolls into view after payment.
3. Decide on session revocation hardening and copy-lifecycle review (copy is now
   plain appointment language; have the barber sign off).
4. Before going to live Razorpay keys: run a small supervised real payment + refund,
   configure Razorpay webhooks/backup verification if desired, and add monitoring
   (Vercel logs / Supabase alerts).
5. Add automated tests and a simple uptime check to support TRL 6+.
