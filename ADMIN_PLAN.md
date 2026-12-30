# Admin Access & Dashboard — Plan (next step)

Status: planning only. The only admin change applied now is hiding the public
"Barber" link and adding `noindex` to `/admin`.

## Part A — Keep admin out of customers' sight

What is done now:
- Removed the "Barber" link from the public header.
- `/admin` is not linked anywhere on the public site.
- `/admin` has `robots: noindex, nofollow` and the title "Staff Access".
- All admin APIs still require the signed HttpOnly session cookie (`401` otherwise).

Options for the next step (pick one when we build the dashboard):
1. **Keep `/admin`, unlinked (simplest).** Staff bookmark it. The PIN gate is the real
   security; unlinked + noindex keeps it out of casual view and search engines.
2. **Move to a private path (recommended for extra privacy).** Use a non-obvious path
   such as `/studio` or `/bmt-control` (ideally configurable via an env var like
   `ADMIN_PATH`) and return 404 for `/admin`. Still PIN-protected.
3. **Add a discreet staff entry gesture.** For example, tapping the footer/location
   pill 5 times or a keyboard shortcut opens the PIN screen, so the barber does not
   need to type a URL on the phone. Optional, not required.

Session hardening (optional, TRL 5 item):
- Shorten session lifetime or support server-side revocation so "Lock" invalidates a
  copied cookie immediately. Current cookie is stateless with a 12 h expiry.

## Part B — Make the admin dashboard "proper"

Current state: functional single-column dashboard with header chips, Quick Controls,
Today / Upcoming / Block Slots tabs, and booking cards. It works, but info density and
navigation can be improved.

Proposed layout (mobile-first, because the barber will mostly use a phone):

1. **Top bar**
   - Brand + live status ("Open now" / "Closed today"), date in IST.
   - Quick action button: **Refresh** (subtle) and **Lock** (clear).
   - Remove technical integration chips from the main view or move them into a small
     "System" footer; staff need shop status, not "Supabase Live".

2. **Dashboard home (Today)**
   - Summary cards: **Today's bookings** (count), **Today's revenue** (₹), **Open
     slots left**, **Active 5-min holds**.
   - **Next appointment** card highlighted: time, customer name, service, phone with
     one-tap Call and WhatsApp buttons.
   - **Today's timeline**: vertical list of slots (10:00 → 18:15) showing each state
     clearly — Booked (customer + service + ref), Held (countdown), Blocked (tap to
     reopen), Open (tap to block as walk-in), Past.
   - Keep **Walk-in Now** as a big primary button, and **Close Today / Reopen Today**
     in a visually separate "Danger zone" with confirmation for closing the whole day.

3. **Bookings tab**
   - Segmented filter: **Today / Upcoming / All** (plus search by name, ref, or phone).
   - Group by date; each booking card shows time, customer, service, ref, amount paid,
     style note, photos (tap to enlarge), home address for home visits, and Call /
     WhatsApp links.
   - Add status actions if the shop wants them: Mark completed / No-show / Cancel
     (needs new API endpoints and a cancellation policy).

4. **Slots & Days tab**
   - Date-first flow: pick a date, see that day's slot grid, tap a slot to block or
     reopen it; "Close entire day" as a separate action.
   - Form for adding a block (date, scope, reason) stays, but shows optimistic updates
     and an Undo toast.
   - List of upcoming blocks with quick remove.

5. **Interaction polish**
   - Keep the instant optimistic updates already built, add a short toast
     ("4:45 PM blocked • Undo") so accidental taps are easy to reverse.
   - Large touch targets (≥ 44 px), sticky bottom navigation on mobile
     (Today • Bookings • Slots), safe-area padding.
   - Loading skeletons instead of "Checking session..." text; clear empty states.
   - No customer-facing changes and no pricing/duration changes in this step.

## Suggested order of work
1. Agree on access option (keep `/admin` vs private path vs gesture).
2. Build the new mobile-first dashboard shell + Today view (summary, next
   appointment, timeline with existing optimistic actions).
3. Add Bookings filters/search and Slots & Days view.
4. Optional: completion/no-show/cancel actions, toast+undo, session hardening.
