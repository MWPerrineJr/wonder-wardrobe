# Spec: The Standing Chair

What this project is and does, as it stands. It's the authority: where another
document disagrees, this one wins. On `main` it matches the code. On a change
branch it's updated first, in Stage 2, and spec and code must match by the merge.
Describe the project; don't narrate the change.

Skills applied: none (no data or model work) · Changes that shaped it: see `docs/changes/`

## The project

### The problem

Small beauty and wellness businesses (hair, nails, waxing, makeup, massage,
skincare, brows, spa) need online booking, payments, a team calendar and
honest customer feedback. Most can't run a separate tool for each, or tell
which reviews are fake.

### What it is

The Standing Chair (thestandingchair.com) is a paid SaaS web app. Customers
find a shop, book and pay for an appointment, and leave feedback afterwards.
Owners run the shop from a dashboard: services, team, hours, payments, billing,
analytics, AI briefings, feedback and client notes. It's judged by shops that
stay live and paying, bookings that arrive without the owner's help, and
feedback the owner can trust.

## Concerns

<!-- Open risks a careful engineer or analyst would escalate. Each one resolved
or explicitly accepted before Build. -->

| Concern                                                                                                                                                                                                                                                               | Why it matters                                                                                                                                                                                                                                                     | Owner   | Resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1. Service categories reset. Zod 4 fills in defaults inside optional fields, so `ServiceFields.partial()` would write `category: "hair_barber"` on every update that leaves it out, such as the active/paused toggle (checked against zod 4.6.6)                     | Changes shop data without anyone noticing; nail and massage services would be listed as barbering                                                                                                                                                                  | Michael | Resolved in design, confirmed 2026-12-20: R19 keeps the rule that an update writes only the fields it sends, and a test proves it                                                                                                                                                                                                                                                                                                                                               |
| C2. Zod 4's `uuid()` refuses ids whose version or variant digits aren't RFC 9562, such as `00000000-0000-0000-0000-000000000001`. Zod 3 accepted any 8-4-4-4-12 hex                                                                                                   | The intent says each schema accepts the same input. All ids the app makes are version 4, and the repo has no others except the nil UUID, which zod 4 accepts and which appears only in SQL. Rows made by hand or through Lovable's chat can't be checked from here | Michael | Resolved 2026-12-20: keep `uuid()`. Before the build, a read-only query in Lovable's chat counts stored ids that break the rule; if any do, stop and decide again                                                                                                                                                                                                                                                                                                               |
| C3. Zod 4's `datetime()` requires seconds, so `2026-12-20T15:30Z` is now refused                                                                                                                                                                                      | The app always builds timestamps with `toISOString()`, which includes seconds; only an outside MCP client that sends `from` or `to` without seconds is affected                                                                                                    | Michael | Accepted 2026-12-20. R18 says it                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| C4. "Word for word" covers each issue's `message`, not the whole toast. The toast shows zod's JSON list of issues (R21), and zod 4 changes the JSON around our text (`origin` instead of `type`, no `exact`, different key order)                                     | Someone could read the intent's constraint as "the toast is unchanged"                                                                                                                                                                                             | Michael | Accepted 2026-12-20. R20 and R21 say what's kept. Plain-language toasts are listed under "Not in the project yet"                                                                                                                                                                                                                                                                                                                                                               |
| C5. The intent's criterion 6 names 7 files. Custom zod messages are in 6: the analytics-insights "message" is a normal result, not a zod message. One message the intent didn't count, "The review link must start with https://", is in `owner.functions.ts`         | The proof would look for a message that doesn't exist                                                                                                                                                                                                              | Michael | Resolved 2026-12-20: the intent's file list and criterion 6 now name the 6 files (R20 has the full list)                                                                                                                                                                                                                                                                                                                                                                        |
| C6. Unit tests can't load the schemas. They live in `*.functions.ts`, `*.server.ts` and the MCP tool files, which use the `@/` alias or TanStack Start, and the test runner is plain Node                                                                             | Criteria 6 and 7 need tests on those schemas; "minimal port" says to change only what zod 4 breaks                                                                                                                                                                 | Michael | Resolved 2026-12-20: move the schemas those criteria cover into plain modules, as `social-links.ts` and `provider-profile.ts` already are, and write the tests against zod 3 first so they prove nothing changed. The intent's minimal-port constraint records this exception                                                                                                                                                                                                   |
| C7. How exposed the live site is can't be verified. TanStack Start doesn't limit POST bodies (R26), and the host's limit is unknown                                                                                                                                   | Decides how urgent this change is, not how it works. Anyone who signs up can reach the array schemas; no function open without sign-in takes an array                                                                                                              | Michael | Accepted: the change removes the cause either way                                                                                                                                                                                                                                                                                                                                                                                                                               |
| C8. The AI SDK and MCP SDK turn zod 4 schemas into JSON Schema differently from zod 3                                                                                                                                                                                 | The model and MCP clients see a slightly different schema. Tests never call the real model, so this can't be proved before release                                                                                                                                 | Michael | Accepted 2026-12-20: after publishing, check one AI briefing and one shop report on the Lovable preview                                                                                                                                                                                                                                                                                                                                                                         |
| C9. Real shops that are live only through a `sandbox` subscription would go offline if real shops counted only `live` subscriptions, as an early draft of R28 proposed. Before Lovable's go-live, the published app charged in test mode, so early shops may have one | A shop owner loses their public page and bookings without warning                                                                                                                                                                                                  | Michael | Resolved in design 2026-12-21: `shop_is_live()` doesn't change (R28 keeps test shops off the live site in the server instead), so no real shop loses its status. A read-only query in `plan.md` counts such shops for the record                                                                                                                                                                                                                                                |
| C10. The test-mode settings may be missing or stale in Lovable: the sandbox Stripe connection, the sandbox webhook secret, the test publishable key (`pk_test_…`), and a Stripe sandbox webhook endpoint that reaches this app                                        | Test mode would fail in the preview, though never fall back to live                                                                                                                                                                                                | Michael | Open: the person checks each setting with the checklist in `plan.md` before the by-hand test. The build can go ahead without it, because a missing setting refuses payments in the preview and never falls back to live                                                                                                                                                                                                                                                         |
| C11. The mode comes from the request's address. If the rule were wrong, or an address could be forged, the live site could charge in test mode                                                                                                                        | Fake "paid" shops or bookings on the live site                                                                                                                                                                                                                     | Michael | Accepted 2026-12-21: an exact match on the preview's own addresses (two since 2026-12-25), everything else `PAYMENTS_ENV`, and a unit test for look-alikes (R27). The forwarded-host header is trusted only when the request URL is `localhost`, as in the Lovable sandbox; `/owner/diagnostics` shows the address the server sees, which on the live site must not be `localhost`. Even a forged test request can only touch test shops, which the live site never shows (R28) |
| C12. After checkout Stripe returns to an address built from `APP_URL`, which is thestandingchair.com, so a test payment in the preview lands on the live site                                                                                                         | The tester ends up on a site where the test shop is hidden                                                                                                                                                                                                         | Michael | Accepted 2026-12-21: return to the request's own address when it's allowed (R27), and the person adds the preview to `APP_URL_ALLOWLIST` in Lovable                                                                                                                                                                                                                                                                                                                             |
| C13. Emails from a test shop (booking confirmations, surveys, notices) link to thestandingchair.com, where test shops are hidden                                                                                                                                      | A tester following an email link sees "not found"                                                                                                                                                                                                                  | Michael | Accepted 2026-12-21: emails keep using `APP_URL`; testers open links in the preview                                                                                                                                                                                                                                                                                                                                                                                             |
| C14. Shops made in earlier tests are real shops (`is_test` false) and stay as they are                                                                                                                                                                                | Old throwaway shops may still be live on the site                                                                                                                                                                                                                  | Michael | Accepted 2026-12-21: the person deletes any that are left over                                                                                                                                                                                                                                                                                                                                                                                                                  |
| C15. Lovable's own design lets the browser's publishable key choose the mode. This project stopped that on 2026-09-01 (`4f390ec`): the server took the mode the browser sent, so a test card could make a real shop paid                                              | Going back to Lovable's design reopens that hole                                                                                                                                                                                                                   | Michael | Accepted 2026-12-21: the server keeps deciding and never trusts the browser (R27). The browser uses the same rule only to pick which publishable key to load                                                                                                                                                                                                                                                                                                                    |

## Requirements

### Product

- **R1 Roles.** There are four roles: customer, provider, owner and admin.
  Sign-in uses Supabase Auth. Authorization happens on the server; checks in
  the browser only decide what to show.
  After an email sign-up, the "Check your email" screen tells everyone that they may already have
  an account, with ways to sign in or reset the password: an address that's taken gets no email,
  and the screen doesn't say which case it is.
- **R2 Public pages.** Anyone can open the landing pages (`/`, `/owners`), the price
  (`/pricing`, linked from the home page: only what one barber pays and the processing fee's rate), the
  demo, the list of live shops (`/shop`), a shop's page (`/shop/<slug>`), the
  walk-in page (`/shop/<slug>/walk-in`), a survey link (`/survey/<token>`) and
  the policies (`/terms`, `/privacy`, `/cancellation`, linked from every
  footer). An invite for a booth renter (`/booth-invite/<token>`, R36) opens too, but isn't in the
  sitemap or search engines, and so does a client's payment page (`/pay/<token>`, R38).
  `/sitemap.xml` lists live shops.
- **R3 Paid-only shops.** A shop is live only with a trial, a paid plan, a comp
  grant or the one-time 30-day free window. `shop_is_live()` gates the public
  page, listings, the sitemap and, by trigger, every new booking. Test shops never
  show on the live site, whatever `shop_is_live()` says (R28). An
  offline shop's dashboard is locked behind "Choose a plan", except for downloading
  its records (R32, R33), which a link at the top jumps to, sending a phone refund a
  client is still owed (R38), and deleting it.
- **R4 Booking.** A customer picks a service, a provider or "any provider", a
  date and a time. Times follow the shop's clock (`shops.timezone`), converted
  and displayed only through `src/lib/booking-time.ts`. The server checks
  opening hours and holds the slot. A shop can ask for no prepayment, a
  deposit or full payment through Stripe, once payouts are connected and the
  owner has accepted the processing fee (R29). Only the server (service role)
  writes `bookings`.
- **R5 Cancellation and refunds.** Every cancellation goes through
  `cancelBooking` in `src/lib/booking-cancellation.server.ts`. It applies the
  shop's policy (free-cancellation window, late fee, rescheduling). When the
  shop cancels, the customer gets a full refund and the Google Calendar event
  is removed. A payment by phone that is waiting is ended first (R38). A payment for a time that's no longer available is refunded in
  full. Refunds come out of the shop's Stripe balance, and the shop bears the
  processing fee, except on that last kind (R29). A refund that fails
  shows "Refund failed" on the schedule, with no retry button.
- **R6 Walk-ins.** The walk-in page books the next free slot without signing
  in. Walk-ins get no survey.
- **R7 Owner dashboard.** Onboarding creates a shop with up to 10 services.
  The dashboard has tabs for services, Team (the owner is the first provider;
  providers are added by name, renamed and paused; booth renters are invited, R36), hours and time zone,
  links, cancellation policy, payouts and prepayment, billing, analytics,
  feedback, clients and support. Providers added by name can't sign in.
- **R8 Providers.** The schedule opens on today at the shop (the first one, for
  someone with several), not on the device's date.
  A signed-in provider sees their schedule for a date range
  and sets a booking's status.
- **R9 Analytics.** The page opens with what an owner can act on. First this month's money received
  and profit, from the same function as Sales → By month (R33). Then "Fill the week": for today and
  the 6 days after, on the shop's clock, the opening hours for each active provider, less pending and
  confirmed appointments, by booking's own rules. Today counts from now, and a chair is only counted
  while the shop is open. Time blocked in Google Calendar isn't taken off, and the page says so. With
  nobody taking bookings, nothing is open. Beside it, the clients the Clients tab lists under "Needs a
  recall" and who weren't contacted in the last 14 days: the first five by spending who have an email
  or phone number, with recall links (R11). Below them are the clients contacted in the last 14 days,
  the newest five by name with Undo, also those who weren't overdue or have booked since. Then, for the
  last 90 days, how many clients were contacted and how many booked within 30 days after that. Each
  client counts once, at the list price of the first booking they made after a contact. A booking that
  was cancelled, was a no-show or still waits for payment doesn't count. The page says "after", never
  "because of": some would have come back anyway. If the contacts can't be read, the overdue clients
  still show, without them.
  Each part loads on its own, so one can fail without the others. Without the Analytics plan
  the page shows none of these parts, the month included. The server checks the plan for open hours
  and overdue clients; the month's figures are also in the Sales tab, which doesn't need it. Links open
  the dashboard on the right shop and tab, and the setup tour doesn't start by itself then.
  Below that, analytics cover the last 7 to 365 days (default 30), or dates the owner chooses, on
  the shop's clock. Chosen dates are whole days, both included, at most 366 and none after today;
  today counts until now. They're compared with the same number of days just before. They have no
  AI briefing, because each choice would be a paid AI call. An AI briefing explains the numbers once the range has enough
  appointments. Below that, the page says how many appointments it needs. The AI service is
  sent totals and the names of services and providers, never a client's name. A saved
  briefing is shown until its totals or its sales by service or provider change.
  Clients are counted as on the Clients tab (R11): by account, and walk-ins by the digits of
  their phone number. Cancellations and no-shows aren't visits. A booking left at the payment page was
  never made, so it's in none of these figures. Averages per service, provider and
  overall count completed and confirmed appointments only. Capacity compares booked time with the
  opening hours, to the minute, times the providers active today (at least one), so older periods are approximate. Chosen dates
  count their own weekdays, and the last so many days an average week.
  A day whose hours were never set counts as 9:00 to 18:00, as booking treats it.
  Each chart opens with a sentence that says what it shows. It comes from fixed rules, not AI, and says
  so when there's too little to go on. Money received has a bar for each day (each week from 91 days, each
  month from 181) and its total beside the period before. Kept and lost appointments share one chart. Kept
  is completed or confirmed, lost is cancelled or a no-show, and lost ones are also shown at list prices.
  One whose time has passed while still pending is "Not confirmed", neither kept nor lost.
  For each opening hour the page shows how full it is: the time booked in it out of the time open in it,
  for each active provider. An appointment counts in every hour it covers, by booked time, on the shop's
  clock. Time booked outside opening hours is in the total but in no hour, and the page says so. The
  emptiest hour is named from 10 appointments on. When hours tie, the emptiest day is named, or none.
  Sales by service and by provider count a checked-out appointment (R31) as its ticket: what was
  charged after discounts, before tax and tips, on the day of the sale, as in the daily totals
  (R32). One that isn't checked out counts at its list price. None counts twice, also when its sale
  is outside the range. A voided sale doesn't count, also when it was voided after the range. A refund takes its money off on the day it's
  given, but not the visit. Services are grouped by the name on the ticket, and products are one line.
  Each product is also listed under that line. Beside both tables is the money per booked hour, for
  completed and confirmed appointments in the range that have ended: what their tickets charged for
  services, counted the same way, or the list price, divided by the time booked in the calendar.
  Extras on a ticket count for the appointment's own service and provider. A ticket without an
  appointment has no time, so it isn't in it, and the page says so.
  Booked revenue and the overall average ticket stay at list prices.
  The tables of services and providers sort by any column. On a phone they show the name, sales and money
  per hour, and the rest when it's held sideways.
  The owner can download these figures as a CSV file: a row for each service, product and provider,
  with the dates in it. It's made from what the page shows, so the two can't differ. It has no
  client names, and text a spreadsheet would run as a formula is kept as text.
  Last, for the past 12 months whatever dates are chosen, the page shows how many clients had their
  first visit in each month and how many were back on a later day within 60 days. The share counts
  only clients whose 60 days are over; the others are too early to tell. With it are the new and
  returning clients of the chosen dates, and who came most. Deleted accounts are left
  out. A new shop's regulars look new at first, and the page says so. The two load on their own.
- **R10 Feedback.** After an appointment, the customer gets a survey link and
  gives a 1 to 5 rating and a message. Every feedback source is scored in two
  server-side steps: the `score_feedback_fraud` insert trigger (fixed rules),
  then the `enrich-feedback` AI job (authenticity and abuse), combined by
  `src/lib/feedback-moderation.ts`. Quarantined rows are left out of feedback
  KPIs, analytics ratings and AI reports. An owner's decision
  (`owner_reviewed_at`) always wins. AI moderation only watches until
  `AI_MODERATION_ENFORCE=true`. Shop reports are written daily, longest-waiting
  shops first, at most five per run.
- **R11 Clients.** Owners keep notes on clients and see each client's history.
  Recall uses mailto and sms links the owner sends, never app email. Tapping one saves that the client
  was contacted: their latest booking and the date at the shop, once a day at most, and never a name, a
  number or the message. The app can't see whether a message was sent, so it says "Contacted" and has
  Undo. The link opens whether or not the save works, and the owner is told when it may not have. The
  Clients tab shows the last contact. This doesn't need the Analytics plan. Only the shop's owner can
  save, undo or see a contact, and only the server writes them (`client_contacts`). After "Delete my
  account" a contact leads to nobody, because the booking no longer says whose it was.
- **R12 Billing and end of term.** Owners start a trial, choose a plan, redeem
  comp codes, turn auto-renew off and on and open Stripe's portal, all on the Billing
  page (`/owner/subscribe`; `?shop=` picks one of several shops). Every owner page links to
  it, and so does the account menu, which is the way there on a phone. The owner pages share one top
  bar: Dashboard, Analytics, Feedback, Billing and Contact, and for platform staff Support and
  Diagnostics. Below 768 px these links are in the account menu instead. The Payments tab
  shows the shop's plan and links to Billing. Both have the auto-renew switch while a plan is
  running; turning it off asks first, and the change shows at once, without waiting for Stripe's
  message. There is one price: $120 a month or $1,000 a year for each barber taking bookings, and
  never fewer than one (`src/lib/pricing.ts`). Booth renters (R36) aren't on the shop's team, so
  they don't count. Choosing monthly or yearly opens
  `/owner/subscribe/checkout`, with the total for the shop's team, the renewal terms and a box to
  agree to the Terms and Cancellation Policy. The server counts the barbers itself; if the count
  isn't the one the owner agreed to, no checkout starts and the page says the new total. If the
  shop's plan can't be checked, the page gives the reason.
  The bill follows the team. Adding someone, or letting them take bookings again, shows the new
  total first, and the server refuses it without agreement to that number of barbers. Added days
  are charged on the next bill with a monthly plan and at once with a yearly one; unused days are
  credited to the next bill. Nothing is asked or changed with lifetime access, without a running
  plan, or for the first barber. The change to the team is saved even if Stripe can't be reached.
  Stripe is also matched to the team when it confirms a plan, when a barber deletes their account,
  and once a day in the `shop-lifecycle` job. From the preview, a real shop's bill can't be changed
  (R28). The card form appears once it's ticked. The server refuses
  a checkout without agreement to the current version, and stores that version on the checkout and
  subscription in Stripe. A missing or unknown plan, a shop that isn't the owner's or one that already has a
  plan goes back to Billing. Stripe returns the owner to Billing, which looks for the plan
  for a minute and hides the plan picker meanwhile. After that it says not to pay again and
  links to Contact. Once a plan has ended, Billing shows the plans to choose from again.
  Before each checkout the server asks Stripe about that shop: it closes any checkout left
  open, and if a plan has already started it refuses and sends the owner to Billing to wait
  for it. Two checkouts started at the same moment are the same
  one in Stripe. If Stripe can't be checked, no checkout starts and the page says so. The
  trial is 30 days from the day the shop is created (`TRIAL_DAYS` in
  `src/lib/trial.ts`), however late the owner checks out. Checkout adds one free
  day to what is left of the trial or the free window, so Stripe, which rounds
  down, shows the same number of days as the app (more in the last day). It never sends less than 49
  hours, because Stripe refuses a trial under 48; nobody is charged before the
  date they were told. A trial already started in Stripe keeps its end date. The daily
  `shop-lifecycle` job (08:15 UTC) takes a lapsed shop offline and emails the
  owner. It sends a reminder 7 days before deletion and deletes the shop 30
  days after it went offline, but only once `SHOP_DELETION_ENABLED=true`.
  Both emails link to the dashboard, where the owner can still download sales and
  expenses (R32, R33).
  Until then it only logs what it would delete.
- **R13 Account deletion.** The person types DELETE to confirm. For owners,
  their Stripe subscriptions are cancelled at once with no refund, and their
  shops are deleted. For customers, `anonymize_customer_records` strips their
  name and contact details, and the shop keeps the records. Upcoming
  appointments must be cancelled first. `bookings.customer_id` becomes NULL
  when the login is deleted, so code that reads bookings handles a NULL
  customer.
- **R14 Integrations.**
  - Payments: Stripe subscriptions, plus Stripe Connect for shop payouts, in
    test or live mode (R27). A shop's payout account is created with Stripe's
    Accounts v2, once per shop and mode: US, Express Dashboard, with the
    platform covering Stripe's fees and losses. It needs the owner's email;
    without one the owner is told to add it. If the app can't read whether the
    shop already has an account, it stops instead of creating another.
  - Calendar: Google Calendar, through Lovable's connector.
  - Email: Lovable email, for auth emails, transactional emails and survey
    invites.
  - AI: the Lovable AI gateway, model `openai/gpt-5.6-sol`.
  - Support: a Gmail support inbox, for admins only.
  - MCP: an MCP endpoint at `/mcp` with OAuth, offering five tools for an
    owner's own shops.
- **R15 Scheduled jobs.** `booking-maintenance` (every 5 minutes),
  `send-surveys`, `enrich-feedback`, `build-reports`, `plan-notices` and
  `shop-lifecycle` run as `/api/public/jobs/<name>`. Each needs the
  `JOB_SECRET` bearer token.
- **R27 Payments mode.** The server picks the Stripe mode for each request from
  the address it was made to. The Lovable preview has two addresses,
  `preview--cheerful-code-cottage.lovable.app` and
  `id-preview--cb8ddcf9-1e7f-46aa-9db6-91cb52002384.lovable.app` (Lovable's own
  preview link), and both are `sandbox` (test mode). Every other address uses
  `PAYMENTS_ENV`, which is `live` on thestandingchair.com. The address is the
  request URL's host; only when that is `localhost` (the Lovable sandbox, where
  the preview runs) is it taken from `x-forwarded-host`. The browser works
  out the mode with the same rule only to load the matching publishable key;
  the server never trusts it and refuses a request that names another mode.
  In test mode, checkout shows Stripe's test-mode badge and the app's test
  banner, and takes Stripe's test cards. After checkout Stripe returns to the
  address the request came from, when `APP_URL` or `APP_URL_ALLOWLIST` allows
  it.
- **R28 Test shops.** A request is a test request when its mode (R27) differs
  from `PAYMENTS_ENV`, which happens only on the preview of a live project. A
  shop created by a test request is a test shop (`shops.is_test`, set only by
  the server; owners can't change it). Test requests act only on test shops,
  and other requests only on real shops: checkout, subscription changes,
  payouts, prepayment, bookings and booking changes and cancellations (which
  refund) for the other kind are refused. Test shops never count in the admin
  sign-up registry. A shop is
  never created while `PAYMENTS_ENV` is unset or wrong, because its kind
  can't change later. Locally and in CI
  `PAYMENTS_ENV` is `sandbox`, so there are no test requests and no test shops.
  Test shops are never listed or in the sitemap, and their page and booking
  open only on the preview. On the owner's dashboard, their links and QR codes use the
  preview's address, which needs a Lovable sign-in; a real shop's use the live site's. The database refuses a `live` subscription or a
  `live` payment for a test shop. The payments webhook takes events for both
  modes, verifies each with that mode's secret, and applies an event in the
  other mode only to test shops and an event in its own mode only to real
  shops; any other event is recorded and ignored. A `sandbox` deployment
  refuses `live` events. Refunds and subscription cancellations use the
  mode the payment was made in.

- **R29 Processing fee.** Stripe bills its fee on a booking payment to the
  platform, so each online payment to a shop carries an application fee of
  2.9% + 30¢ (`PROCESSING_FEE` in `src/lib/processing-fee.ts`), the percentage
  rounded up to the cent, which comes out of the shop's payout. The client pays
  the listed price. The fee is saved on the booking (`processing_fee_cents`) when
  checkout starts, so it counts only once the payment is made.
  The app takes no online payment for a shop, and doesn't start connecting
  payouts, until its owner has accepted a fee at least as high as today's;
  clients then book without prepaying. Raising the rate needs a new acceptance.
  The owner sees the terms on the Payments tab and ticks a box; the server
  refuses anyone but the owner, and a rate that isn't today's (an old page).
  Acceptances (who, when, what rate) are added by the server only and never
  changed. The same words (`PROCESSING_FEE_TERMS`) are on the Payments tab,
  `/owners` and in the email sent after accepting; the Terms state the same rate.
  A failed email doesn't undo the acceptance. When the app refunds a payment
  that came too late, or one by phone that couldn't become a sale (R38), the shop gets its fee back; on any other refund,
  including a client's own cancellation, it doesn't. The platform bears the difference on cards that cost more than the
  rate, and Stripe takes disputed payments from the platform, which recovers
  them from the shop by hand.

- **R31 Checkout.** The shop's owner, and nobody else, checks a client out: from an
  appointment that is pending, confirmed or completed, or as a new sale. An
  appointment that is cancelled, a no-show or waiting for an online payment, a shop
  that is offline, and the other kind of shop (R28) are refused. The client pays on their
  own phone (R38), or the owner records cash, their own card reader, one of the shop's own
  payment links (R37) or other, and can split a sale between those. The server works out every total (`src/lib/sale-totals.ts`)
  from its own prices for the shop's services, and saves nothing if the owner was
  shown a different amount. Listed prices don't include tax. Tax is worked out after
  discounts, on services, products or both, at the rate the owner set, never on the
  tip. The cash discount is off by default; it applies when everything still to pay
  is paid in cash, to services and products less the online deposit. A deposit larger
  than the total stops the checkout. Checking out marks the appointment completed,
  and its status then can't change until the sale is voided. The same request twice,
  or two at once, leaves one sale.
  A finished sale is never changed. A void undoes a whole sale, only on the shop's
  same day and before that day is closed, and sets the appointment back to confirmed
  (it stays completed if its time was taken since). A refund gives back whole lines
  and any part of the tip, dated the day it's given; each line once, and never more
  tip than was given. A line's refund includes any online deposit in it, which the
  shop hands back itself: only money paid by phone goes back through Stripe (R38), and the appointment still
  can't be cancelled, so the deposit can't be returned twice. Sales
  don't hold the client's name.
- **R32 Daily totals.** For one day on the shop's clock: money by payment method and
  provider, tips, tax, refunds, online payments on the day they were paid (saved as
  `paid_at`), online refunds on the day they were made (`refunded_at`), processing
  fees and late fees kept. An online deposit is counted once, from its booking.
  Closing the day saves the cash expected and counted. It doesn't lock the day: later
  entries show as added after closing, and the owner can close again; every count is
  kept. The owner can download all sales as a CSV file, also while the shop is
  offline. The file has no client names, and text a spreadsheet would run as a
  formula is made safe. Everywhere in the app, amounts from $1,000 up are written with
  commas; files and the boxes for typing an amount hold plain numbers.
- **R33 Expenses and monthly profit.** The shop's owner, and nobody else, sees what the
  shop spent, in the Sales tab, a month at a time; only the server writes it. An expense
  can't be dated in the future. Unlike sales, expenses can be changed and
  deleted. A repeating expense is added once a month, on its day by the shop's clock, or
  the month's last day when the month is shorter; one that starts in the past is added for
  each month since. Changing one leaves what it already added as it was. One the owner deleted doesn't come
  back, and stopping a repeat keeps what it added. A month's profit is the money
  received (R32) less sales tax collected, tips, processing fees and expenses; profit
  plus tips is shown beside it. A month equals the sum of its days (R32), and the owner can
  go back to earlier months. The month says how many completed appointments in it were
  never checked out, because what was paid at the shop isn't counted; one paid in full
  online, or free, isn't one of them. It's a record, not tax advice. The owner can download
  all of it for their accountant, even while the shop is offline: one row, by date on the
  shop's clock, for each sale, void, refund, online payment, processing fee and expense, with
  sales tax and tips in their own columns. A month's rows add up to its profit. The file has no
  client names, and downloading it first adds the repeating expenses that are due. Every download says
  when its file is ready, or why there's none.
  Deleting the shop, by any route, deletes its expenses, and the delete dialogs say to
  download the records first.

### Input validation

Input is checked at every boundary before it's used: server functions, HTTP
routes, URL search params, MCP tool arguments and AI output. The database
(constraints, row-level security and triggers) is the last layer, and the only
one every path passes.

- **R16 Library.** Schemas are written with zod and imported from `"zod"`.
  `package.json` asks for `zod ^4.6.6`, and no zod version below 4.6.6 is
  installed anywhere in the dependency tree, so GHSA-mrhx-c7xc-m3w5 doesn't
  apply and `bun run audit` passes. The search-param schema on `/shop` goes
  straight to `validateSearch`, with no adapter package.
- **R17 Server functions.** There are 68 server functions. 55 validate their
  input with a zod schema:
  `.inputValidator((input: unknown) => Schema.parse(input))`. 12 take no
  input. One, `listOwnerTrialEvents` (admin), checks its input by hand (a shop
  id of at least 10 characters) and throws "A shop id is required".
  Order: sign-in middleware (`requireSupabaseAuth`), then the schema, then
  the handler. So a caller who isn't signed in is refused before their input
  is parsed. The handler gets the parsed value (trimmed, with defaults filled
  in) and checks ownership itself. Eight server functions need no sign-in,
  and none of them takes an array: `getBookingContext`, `getMapEmbedUrl`,
  `listPublicShops`, `getPublicShopBySlug`, `getSurveyInvite`,
  `submitSurveyFeedback`, `getWalkInSlots` and `createWalkInBooking`.
- **R18 Field rules.** The same kinds of field follow the same rules everywhere:

  | Field                                        | Rule                                                                                                                                                                                               |
  | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Row id (`shopId`, `bookingId`, …)            | `uuid()`: an RFC 9562 UUID (version digit 1 to 8, variant digit 8, 9, a or b), or the nil or max UUID. Every id the app makes is a version 4 UUID (`gen_random_uuid()`, Supabase Auth). See C2     |
  | Support thread id, OAuth `code`, slug lookup | Non-empty string                                                                                                                                                                                   |
  | Date / time                                  | `YYYY-MM-DD` / `HH:MM`; opening hours `HH:MM` or `HH:MM:SS`                                                                                                                                        |
  | Timestamp (`datetime()`)                     | ISO 8601 in UTC (`Z`) with seconds, and any fraction; a time without seconds, or with an offset such as `+01:00`, is refused                                                                       |
  | Person's name                                | Trimmed, 2 to 80 characters                                                                                                                                                                        |
  | Phone                                        | Trimmed, 7 to 30 characters of digits, `+ ( ) - .` and spaces; may be empty on the profile                                                                                                         |
  | Shop slug                                    | 2 to 60 characters of `a-z`, `0-9` and `-`                                                                                                                                                         |
  | Time zone                                    | A zone from the list (`isTimeZone`). When creating a shop, an unknown zone falls back to `America/Chicago` instead of being refused                                                                |
  | Money / duration                             | Whole cents, 0 to 1,000,000; whole minutes, 5 to 600 (onboarding: 1 to 600)                                                                                                                        |
  | Free text                                    | Booking notes up to 500; survey message 5 to 2,000; client note 1 to 2,000; support reply 1 to 20,000; shop description up to 500 (create) or 1,000 (edit)                                         |
  | Link (`url()`)                               | Anything `new URL()` accepts, any scheme. The Google review link must also start with `https://`. Social and custom links are cleaned up by `src/lib/social-links.ts`, which keeps only `https://` |
  | Return URL                                   | Up to 2,048 characters, then checked by `src/lib/return-url.ts`                                                                                                                                    |
  | Environment                                  | `sandbox` or `live`, and it must match the mode the server picks for the address (R27). Left out (feedback, analytics and insights), it is that mode                                               |
  | Lists                                        | Categories: values from a fixed list; onboarding services: up to 10; custom links: up to 5; opening hours: exactly 7 rows                                                                          |

- **R19 Partial updates.** An update writes only the fields the request sends.
  `updateService` validates with `UpdateServiceFields` (`ServiceFields.partial()`). A request that
  leaves out `category` (such as the active/paused toggle, which sends only
  `is_active`) keeps the stored category, even though new services get
  `hair_barber` by default (`createService` validates with
  `CreateServiceFields`, which adds it). Zod 4 fills in defaults inside
  optional fields, so the schema for a partial update carries no defaults (C1).
- **R20 Our own messages.** These messages are written by us and must read
  exactly as below, in each issue's `message`. Every other refusal uses zod
  4's default wording, such as "Too small: expected string to have >=2
  characters".

  | File                           | Messages                                                                                                                                                                                                                                                                                                                  |
  | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `src/lib/booking.functions.ts` | "Enter your full name", "Enter a valid phone number", "Phone can only contain digits and + ( ) - . spaces"                                                                                                                                                                                                                |
  | `src/lib/walk-in.functions.ts` | "Enter your name", "Enter a valid phone number", "Phone can only contain digits and + ( ) - . spaces"                                                                                                                                                                                                                     |
  | `src/lib/account.functions.ts` | "Enter your full name", "Phone can only contain digits and + ( ) - . spaces", "Type DELETE to confirm"                                                                                                                                                                                                                    |
  | `src/lib/survey.functions.ts`  | "Tell us a little more"                                                                                                                                                                                                                                                                                                   |
  | `src/lib/owner.functions.ts`   | "Enter the provider's name", "Choose a time zone from the list", "Use lowercase letters, numbers, and hyphens only", "Enter a full link starting with https://", "The review link must start with https://", "Service name is required", "Duration must be at least 5 minutes", "Closing time must be after opening time" |
  | `src/lib/social-links.ts`      | "Add a label", "Labels can be 30 characters max", "You can add up to 5 custom links"                                                                                                                                                                                                                                      |

  In `updateShopLinks`, `ShopLinksInput` checks label length (30) and the
  number of links (5) before `normalizeCustomLinks` runs. So "Labels can be
  30 characters max" and "You can add up to 5 custom links" never reach a
  person: a long label or a sixth link gets zod's default wording instead.
  "Add a label" does show, for a link with no label.

- **R21 What a person sees when input is refused.** Most forms check the same
  rules in the browser first (for example name length, survey length and
  minimum duration), so a refusal from the server is rare. When it happens,
  TanStack Start sends the `ZodError` back, and the form shows its `message`
  in a toast. That message is zod 4's JSON list of issues. Each issue has a
  `code`, a `path` and a `message` (the text from R20 or zod's default), plus
  fields that depend on the code, such as `origin` and `minimum` (C4).
- **R22 HTTP routes.** None of these routes includes zod's issues in its reply.
  - `/api/public/calendar-event` (GET) checks its query: a title of 1 to 200
    characters, start and end as timestamps, and optional description,
    location, URL and uid. A bad query gets 400 "Invalid calendar request".
    The app builds these links with `toISOString()`.
  - `/api/public/emails/survey-invite` and `/lovable/email/transactional/send`
    check the job bearer token first, then the body: a template name, a
    recipient email, an idempotency key of at least 8 characters and
    `templateData` (an object of any values). Bad JSON or a bad body gets 400
    "Invalid JSON", "Invalid payload" or "Unknown template".
  - Job routes refuse a missing or wrong bearer token with 401 and repeated
    failures with 429, and answer 503 while the server secret is missing or
    too weak. The Stripe webhook verifies Stripe's signature, and the auth
    email webhook is verified by Lovable's email package.
- **R23 Search params.** On `/shop`, `?slug=<slug>` redirects to
  `/shop/<slug>`. A missing slug, or one that isn't a string, is treated as
  no slug (the schema catches it and gives `undefined`), and the shop list
  shows. It never leads to an error page.
- **R24 MCP tools.** Arguments are checked against each tool's zod shape
  before the tool runs, and refused arguments come back as an MCP error
  result. The shapes are published to MCP clients as JSON Schema.

  | Tool                     | Arguments                                                                                                             |
  | ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
  | `list_my_shops`          | none                                                                                                                  |
  | `list_shop_services`     | `shop_id` (uuid)                                                                                                      |
  | `list_shop_bookings`     | `shop_id` (uuid); optional `from`, `to` (timestamps) and `limit` (1 to 200)                                           |
  | `list_shop_feedback`     | `shop_id` (uuid); optional `status`, `sentiment`, `urgency` (fixed lists), `limit` (1 to 200) and `include_held_back` |
  | `update_feedback_status` | `id` (uuid) and `status`                                                                                              |

- **R25 AI output.** The model's answer is parsed against a zod schema: the
  analytics briefing (`briefingSchema`), the review analysis (`reviewSchema`)
  and the shop report (`reportSchema`). The schemas are sent to the model as
  JSON Schema. After parsing, lists are cut to size (for example at most 5
  drivers and 4 actions in a briefing) and scores are clamped. An answer that
  doesn't fit gives "The model returned an unusable briefing. Try refreshing
  again." or "The model returned an unusable report; it will retry on the
  next run."
- **R26 Request size.** TanStack Start refuses a GET server-function payload
  over 1 MB. It doesn't limit POST bodies; any limit there comes from the
  hosting platform.
- Non-functional: reproducible from a clean checkout with `bun install` and
  `scripts/check.sh`. Tests use one clock and one seed each, and never call
  real external services or models.

### Fallbacks

Each needs a test.

- An unknown time zone when creating a shop: saved as `America/Chicago`.
- `/shop` with a missing slug, or one that isn't a string: the shop list.
- Leaving out an optional field: its default (`environment`: the mode for the address, `days` 30,
  support inbox filter `all`, onboarding service category `hair_barber`).
- Stored custom links that are malformed or not `https://`: left out when
  shown (`parseCustomLinks`).
- Too few appointments for an AI briefing: a message saying how many it needs.
- An AI answer that doesn't fit its schema: the messages in R25.
- A bad body or query on an HTTP route: 400 with a fixed message (R22).
- A request to any address other than the preview's two, including look-alikes:
  `PAYMENTS_ENV` (live on thestandingchair.com) (R27).
- The preview when the test-mode settings are missing: payments are refused
  and name the missing setting (the browser says the preview isn't set up;
  the server says sandbox mode isn't). Never live mode (R27).
- A test request on a real shop, or any other request on a test shop:
  refused (R28).
- A shop with prepayment on whose owner hasn't accepted today's processing fee:
  clients book without paying online (R29).

- **R30 Light and dark.** Anyone can choose Light, Dark or System (the device's
  setting) from the theme menu: next to the account menu, and on the sign-in,
  account, shop list, schedule and policy pages. On a phone the home page has it
  in the footer; the shop page has it on wider screens only. A new visitor gets
  light, whatever their device is set to. The choice is saved on the device, not
  the account, and is set before the page first appears. If the browser blocks storage, a choice lasts until the page
  is reloaded. Both themes use the same color names in `src/styles.css`; rust text
  has its own color, lighter than rust buttons in dark; a shop's banner photo stays
  dark in both. Emails and Stripe's payment form don't follow
  the choice.
- **R34 Chrome on an iPhone held sideways.** That browser hides the top of our pages behind its address
  bar. There, and only there, the content scrolls inside the page, so the top bar can be reached. Pages
  still open at their top, and going back returns to the same place. Turning the phone can lose the
  place on the page.

### Demo

- **R35 The demo.** `/demo` shows "The Sample Chair", a made-up barbershop, on the app's own analytics,
  sales, profit, expenses and clients screens, and on the two a shop's client sees, its page with
  booking and the survey, to anyone, without signing in. Its records cover the last 36 months up to today and are the
  same for everyone on the same day. They're made and added up in the browser, by the code the server
  uses for a real shop, so the demo never asks the server, the database, Stripe, or the email or AI
  service for anything. "Sample data" and the trial link stay in view. The people are made up, with
  `example.com` addresses and 555-01xx numbers, and the AI briefing is written by a person and says so.
  Buttons that would send, save or open a page the demo doesn't have say it's a demo, and nothing
  changes. Files are named `sample-…`. A client marked as contacted stays so until the page is closed.
  Sales open on the last day with sales, and profit on this month, or on the last one in a month's first
  7 days. The client list scrolls in its own box.
  A visitor can book as a client would, without an account: the open times come from the sample
  shop's own bookings, the deposit is 25%, and the confirmation says nothing was booked or charged. The
  survey can be answered, and its thanks say nothing was sent. The map isn't shown, because it asks the
  server.
  A tour of eleven parts starts by itself once on each device; it can be skipped, finished and started
  again. It plays by itself, about three minutes: notes float one at a time beside what they
  explain, the rest of the page is dimmed, bars grow and figures count up. Scrolling, tapping or typing
  on the page pauses it, and so does Pause; Next and Back go note by note. It waits while its tab is
  hidden. With motion turned off on the device, nothing moves and Next is the only way on.
  `/demo?tour=off` opens without it, and `#money`, `#kept-lost`, `#services`, `#hours`,
  `#ratings`, `#overdue`, `#sales`, `#profit`, `#clients`, `#booking` and `#survey` open the page at that part. `/demo/embed`, for other websites, has the
  six steps and the prices, and links to `/demo`.

### Booth renters

- **R36 Booth renters.** Someone who rents a chair is a separate business: they have their own account,
  shop, plan, clients and money. On the Team tab the owner says whether the person they're adding works for
  the shop (a provider, R7) or rents a booth. For a renter the server makes an invite link, which the owner
  sends themselves. It works once, for 14 days, and can be cancelled; a shop has at most 20 open. Every plan
  can invite. The invite page names the shop and says what will be shown. The renter signs up or signs in,
  sets up a shop if they have none (and is brought back), picks their shop and accepts. A used, expired,
  cancelled or unknown invite says so without naming the shop; a cancelled one reads like an unknown one.
  The shop's public page then lists its renters under "Independent professionals here", each with their
  name, photo and a button to their own page. A renter whose shop is offline isn't listed until it's live
  again. A renter can be linked to several shops, and sees them under "You rent at". Either owner can end
  the link; both shops keep all their records, and deleting either shop ends it. A link gives neither owner
  access to the other's records. Only a shop's owner can invite, accept or end for it, a shop can't be
  linked to itself or twice to the same shop, and test and real shops can't be linked (R28). Only the server
  reads or writes `booth_links`, because a row holds the invite's secret address.

### The shop's own payment links

- **R37 Payment links.** On the Payments tab a shop's owner can save the shop's own Cash App, Venmo, PayPal
  and Square links. Each saved one is a way to pay at checkout (R31), and until there is one, checkout says
  where to add them. The screen shows a QR code the client
  scans to pay the shop directly, with the amount and the account in words beside it. The Venmo and
  PayPal codes ask for the amount; with Cash App and Square the client types it, and the screen says so. The app can't see these payments and
  says so: nothing is saved until the owner says the money arrived, and a refund is sent back by the owner.
  There is no fee from us, and neither payouts nor the processing fee (R29) are needed.
  Only the four companies' own addresses are accepted, checked on the server. For Cash App, Venmo and PayPal
  the link is built again from the account name, so an amount in a pasted link is dropped. Only the owner
  sees or changes the links, and only the server writes them; test and real shops stay apart (R28). Day
  totals show each app that took money, and the sales file has a column for each. The demo has no links,
  because its codes would open a real person's page.

### Pay by phone

- **R38 Pay by phone.** At checkout (R31) the owner can show a code the client scans to pay by card, Apple Pay
  or Google Pay on their own phone. It needs payouts connected and today's processing fee accepted (R29), or
  checkout says so instead of offering it. It starts at 50¢ and can't be part of a split.
  - **The ticket** is priced by the server and saved with a secret link, and can't change while it waits. The owner
    adds no tip: the client chooses 15%, 20% or 25% of the services and products (after the discount, before
    tax), another amount or no tip, with nothing chosen beforehand.
  - **The client's page** (`/pay/<token>`) needs no sign-in. It shows the shop, the items and the amounts, never the
    client's or a provider's name, and isn't in search engines. It opens Stripe's page, which takes cards only,
    so money can't arrive days later. Changing the tip closes the first page before opening another.
  - **Paid** is something only the database can say (`settle_phone_payment`), in the same step that saves the sale,
    once. Stripe's message, the owner's screen (every 3 seconds) and the client's page on return can each be
    first, so a late or lost message doesn't matter.
  - **One way to pay at a time.** Showing the code again, on any device, ends the earlier one. Finishing the ticket
    another way, cancelling it or its appointment, and deleting the shop close Stripe's page first. If the client
    had already paid, the sale is saved and the other action is refused. If Stripe can't be asked, nothing
    changes and the owner is told. A wait ends by itself about half an hour after the page opened.
  - **Money that can't become a sale**, for example because the appointment was checked out meanwhile, goes back in
    full, and the shop gets the fee back.
  - **Refunds and voids** of a phone sale go back to the card. They're saved first, then sent, once each; the fee
    isn't returned. At most what was paid by phone goes back that way; the shop hands back the rest. Until
    Stripe has taken a refund, the Sales tab says so on every day and offers to try again, and so does an
    offline shop's locked dashboard. A shop can't be deleted while a client is still owed money.
  - Day totals, the month's profit and both files show the method and the fee (R32, R33). The demo has no pay by
    phone.

## Architecture and deliverables

A TanStack Start (React 19) app, built with Vite and run with Bun, and hosted
and edited through Lovable. Commits to the connected branch sync to Lovable's
editor.

- `src/routes/`: pages and HTTP routes, using file-based routing;
  `routeTree.gen.ts` is generated.
- `src/lib/*.functions.ts`: server functions, each with its input schema.
  `*.server.ts`: server-only logic. Plain modules (for example
  `booking-time.ts`, `social-links.ts`, `provider-profile.ts`) hold logic and
  schemas the unit tests can import.
- Input schemas in plain modules: `booking.schemas.ts`, `walk-in.schemas.ts`,
  `account.schemas.ts`, `survey.schemas.ts` and `owner.schemas.ts` (the
  server functions import them); `shop-search.ts` (the `/shop` search params);
  `mcp-tool-schemas.ts` (the MCP tools' arguments); `ai-output-schemas.ts`
  (`briefingSchema`, `reviewSchema`, `reportSchema`). Other input schemas stay
  inline in their `*.functions.ts` file or HTTP route.
- Payments mode: `src/lib/payments-mode.ts` is the address rule (R27) and the
  shop-kind rule (R28); `src/lib/payments-env.ts` reads `PAYMENTS_ENV` and the
  settings each mode needs; `src/lib/payments-request.server.ts` applies both
  to the request being served.
  The browser's `src/lib/stripe.ts` uses the same rule, and
  `src/lib/stripe-loader.ts` picks the publishable key with it. Only pages that can
  take a payment import the loader, because that alone loads Stripe's script.
- Analytics: `analytics.server.ts` and `fill-week.server.ts` load a shop's records;
  `analytics-build.ts` and `fill-week-build.ts` calculate from them, for real shops and the
  demo. Screens ask through `src/hooks/use-shop-data.ts`, which the demo replaces (R35).
- The demo (R35): `demo-story.ts` (the shop), `demo-shop.ts` (its records), `demo-answers.ts`,
  `demo-daily-work.ts`, `demo-client-view.ts` and `demo-briefing.ts` (what the screens show), and `src/components/demo/` (the tour; its notes are in `demo-parts.ts`).
- `src/lib/mcp/`: the MCP server and its tools.
- `src/integrations/supabase/`: Supabase clients, auth middleware and generated
  types.
- `drizzle/migrations/`: SQL migrations, each with a `meta/_journal.json`
  entry. `supabase/migrations/` is the history from before October.
- Libraries: Supabase (database, auth, row-level security), Stripe, the Vercel
  AI SDK (`ai`), `@lovable.dev/mcp-js`, zod (validation), Tailwind and shadcn/ui.

### API / interfaces (if any)

- The server functions in `src/lib/*.functions.ts` (R17).
- HTTP routes under `src/routes/api/public/` and `src/routes/lovable/` (R22).
- The MCP endpoint `/mcp` and its OAuth metadata at
  `/.well-known/oauth-protected-resource` (R24).

## Testing

- **Unit:** `bun run test` runs `node --test` on `src/lib/*.test.ts`. Tests
  import plain modules by relative path; files that use the `@/` alias or
  TanStack Start can't be loaded.
- **Input validation:** unit tests pin the behaviour of R18 to R25 against the
  schemas in plain modules (C6):
  - each message in R20, word for word, for an input that breaks its rule
    (`validation-messages.test.ts`);
  - a partial service update that leaves out `category` doesn't contain one
    (R19), a new or onboarding service without one gets `hair_barber`, and an
    unknown time zone on a new shop becomes `America/Chicago`
    (`validation-messages.test.ts`);
  - `/shop` search params: a slug passes, and a missing or non-string slug
    gives none (R23, `shop-search.test.ts`); the full journeys check that
    `/shop?slug=` redirects and a non-string slug shows the list
    (`e2e/full/customer.spec.ts`);
  - each MCP tool accepts a valid argument set and refuses an invalid one
    (R24, `mcp-tool-schemas.test.ts`);
  - each AI output schema accepts a known-good answer and refuses a malformed
    one, using fixtures rather than a model (R25, `ai-output-schemas.test.ts`);
  - `package.json` asks for zod 4.6.6 or later, `bun.lock` has no older zod,
    and `@tanstack/zod-adapter` is in neither (R16, `dependencies.test.ts`);
  - `ProviderSelfPatch` refuses fields a provider may not change
    (`provider-profile.test.ts`).
- **Payments mode and test shops (R27, R28):**
  - each address gets the right mode: both preview addresses get `sandbox`;
    thestandingchair.com, `www`, `cheerful-code-cottage.lovable.app`,
    look-alikes and unknown addresses get `PAYMENTS_ENV` (unit);
  - the preview without test-mode settings refuses payments and never uses
    live mode (unit);
  - the webhook takes a `sandbox` event and a `live` event, each verified with
    its own secret, and an event in the other mode for a real shop changes
    nothing
    (unit, fake Stripe);
  - the database refuses a `live` subscription or payment for a test shop,
    owners can't change `is_test`, and test shops are never listed (database);
  - a test request on a real shop and a live request on a test shop are
    refused (unit);
  - a test shop's page doesn't open on a live address, and every payment and
    booking action refuses it there (browser, full);
  - on a live address a test shop's booking can't be changed or cancelled, by
    the shop or the customer, and the admin registry leaves it out (browser,
    full); an owner can't create a test shop (database);
  - a shop isn't created while `PAYMENTS_ENV` is unset or wrong (unit).
- **Payout accounts (R14):** the request sent to Stripe (unit); the missing
  email, one account per shop, reused when connecting again, and a failed lookup
  that creates none (browser, full).
- **Processing fee (R29):** the amount, the acceptance rule and the wording
  (unit); the fee on a real checkout call, a shop without a current acceptance,
  who may accept, connecting payouts, and refunds (browser, full); who can read
  and write acceptances (database).
- **Analytics charts (R9):** how full each hour is, sorting, and every sentence with too little data, one
  item and ties (unit); lost appointments, the bars by day, sorting by mouse and keyboard, hours on the
  shop's clock, and new and returning clients when one request fails (browser, full); the columns on a
  phone, upright and sideways (browser, full).
- **Owner menu (R12):** the links on each page, on a phone and a computer, which ones only staff see,
  and that the bar fits a phone held sideways (browser, full).
- **Booth renters (R36):** an invite's 14 days, its states and messages (unit); who can read, write and
  link, and deleting either shop (database); inviting, signing up from an invite, accepting, ending from both
  sides, refusals and the list on the shop's page (browser, full).
- **Contacted clients (R9, R11):** the 14, 30 and 90 days, what counts as a booking afterwards,
  walk-ins, and the wording (unit); saving from both pages, Undo, the next client moving up, another
  owner refused, a failed save and unreadable contacts (browser, full); who can read and write them,
  one a day, and a deleted account or shop (database).
- **Chrome on an iPhone (R34):** what scrolls sideways, upright and in Safari, opening a page, going back
  and dialogs (browser, full). Whether the address bar still hides the top can only be seen on a phone.
- **Payment links (R37):** which links are accepted, refused and rebuilt, and the amount in each (unit);
  saving, paying by code, a split, a refund, and who is refused (`e2e/full/payment-links.spec.ts`).
- **Pay by phone (R38):** the tip and the totals (unit); one sale however often it's reported, what the server
  may change, and refunds owed (database, `99_phone_payments.sql`); owner and client side by side, a lost
  message, cancelling, a page that expires, refunds that fail, and who is refused
  (`e2e/full/phone-payments.spec.ts`).
- **Demo (R35):** the records on six dates, among them a leap day and clock changes, their story, and that
  Sales and analytics agree to the cent (unit); no request to a real service, every button, the tour by
  itself and with mouse and keyboard, pausing, motion turned off, every note beside its part on a
  computer and a phone both ways, addresses, and the time to calculate on a slow phone (browser, full).
- **Light and dark (R30):** the rule, the page-head script against that rule,
  blocked storage, the contrast of the light colors, and no fixed red or faint
  example text (unit); a new visitor, a saved choice after a reload, System
  following the device, no wrong theme while loading, and example text in empty
  fields in both themes (browser, smoke).
- **One price (R12):** the total, the minimum of one, and the old plans refused (unit); who counts,
  the quantity Stripe receives, a team that changed during checkout, and the bill following each
  way the team can change (browser, full); the pricing page's price and fee (browser, smoke) and the way
  there from the home page (browser, full).
- **Sign-up (R1):** an address that already has an account is offered sign-in and a password reset
  (browser, smoke).
- **Database:** `bun run test:db` runs `supabase/tests/*.sql` against a local
  database, inside one transaction that's rolled back.
- **Browser:** the Playwright smoke tests (`e2e/*.spec.ts`) use fake auth and
  a fake backend. The full journeys (`e2e/full/`) run against the local
  database and a fake Stripe.
- **Other checks:** `scripts/check.sh` also runs format, lint, typecheck, the
  migrations check, gitleaks and `bun run audit` (`--audit-level=high`).

## Not in the project yet

- Staff sign-in. Providers added by name can't sign in.
- A retry button for failed refunds.
- Tested against real Google Calendar, real Stripe refunds, or `/mcp` with a
  real signed-in user.
- An unsubscribe link in survey emails.
- Plain-language server validation errors. The toast shows zod's JSON (R21).
- Rejecting non-`https` links in `url()` fields (`avatar_url`,
  `cover_image_url`).
- A server function that uses `ProviderSelfPatch`. Today only its test does.
