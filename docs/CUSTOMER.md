# Stage 5: customer workspace

**Status: implemented and tested locally. Not yet exercised against your real Supabase project.**

## What customers get
Plain tabs along the top (Overview, Bookings, Saved, Messages, Profile). There is no fixed bar at the bottom of the screen anywhere on the public site or in the customer area.
| Section | What it does |
|---|---|
| Overview | Things that need attention (quotes to decide, jobs to confirm, completed jobs to review), counts, active bookings, profile prompt |
| Request a service | From any professional's profile: job title, description, service, location, address, preferred date and time. Sends a request and starts a conversation |
| Bookings | Active, Completed, Cancelled, All, with paging |
| Booking detail | Progress bar, the professional, the itemised quotation, history in plain language, progress notes, agreed amount, dispute status and outcome, review |
| Decisions | Approve or decline a quotation; cancel while allowed; confirm the job is complete; report a problem; rate a completed job |
| Saved | Professionals you saved (anyone no longer listed drops out) |
| Messages | Conversation list with unread counts (reading and replying come in the next stage) |

## Fixes from your phone screenshot
- Removed the dark bottom navigation bar on phones. A small menu button in the header replaces it.
- The Location filter showed "Selected area"; it now shows the real place name (for example "Warri, Delta"). Same fix in the admin filters.
- The filter panel opened fully expanded and filled the screen; on phones it is now closed behind a button with an active-filter count, and always visible on large screens.
- Signing in from a protected link dropped the query string (for example `?pro=...`); it is now kept.

## Database (migration 0017, no new tables)
- **Privacy fix:** customers could read a professional's draft quotations. Drafts are now visible only to the professional until sent.
- **Request limits:** at most three open requests with one professional, ten requests per day, a required title.
- `customer_dashboard()` (invoker, so row level security limits it), `customer_bookings()` and `customer_booking_detail()`. They return the professional's name even after they are unlisted (with no public link) and hide resolution notes until a dispute is resolved.

## Honest limits
- Payment is not active, so approved jobs show the agreed amount with a note instead of a pay button.
- Customers cannot message yet, and professionals cannot yet build or send quotations from the UI (both are Stage 6). Until then quotations can only come from the database functions, so on a real project an end-to-end customer test needs a quotation created through SQL.
- Nothing was rendered against a live Supabase.
