<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Fake-review scoring runs in two server-side steps for every feedback source: the `score_feedback_fraud` insert trigger (instant rules), then the `enrich-feedback` AI job (authenticity + abuse), combined by `src/lib/feedback-moderation.ts`. Quarantined rows are excluded from feedback KPIs, analytics ratings and AI reports; an owner decision (`owner_reviewed_at`) always wins. Why: every source is checked the same way, and the AI catches what fixed rules miss.
- Shops are paid-only: `shop_is_live()` gates the public page, listings, sitemap and (by trigger) every new booking; there is no free tier. Why: the Cancellation Policy promises a shop goes offline when its term ends, and the database is the one place every booking path passes.
- "Delete my account" keeps shop records: `anonymize_customer_records` strips the person's name and contact details, then `bookings.customer_id` goes NULL when the login is deleted, so code reading bookings must handle a NULL customer. Why: Privacy Policy section 7 promises shops keep their records without the person.
- New SQL migrations go in `drizzle/migrations/` with a `meta/_journal.json` entry; `supabase/migrations/` is the pre-October history.
- Client recall uses owner-sent mailto/sms links, not app emails. Why: re-engagement mail is marketing and is not allowed on the app email channel.
- Only the server (service role) writes `bookings`; the database refuses signed-in users, so server functions must check who is asking. Every cancellation goes through `cancelBooking` in `src/lib/booking-cancellation.server.ts`. Why: customers could mark a booking paid, and a cancellation that skips that function skips the refund.
- Appointment times follow the shop's clock (`shops.timezone`): convert and display them only with `src/lib/booking-time.ts`, never the browser's or server's own zone. Why: the customer's offset was used before, which moved opening hours for travellers and shifted bookings across clock changes by an hour.
