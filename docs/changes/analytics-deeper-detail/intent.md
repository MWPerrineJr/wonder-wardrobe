# Intent: deeper detail on the analytics page (analytics 3 of 3)

Branch: `analytics-deeper-detail` · Author: Michael (owner) · Date: 2026-12-29 · Status: accepted
Source: review of the analytics page, 2026-12-28, and the scope left by changes 1 and 2

## Problem

The page shows what sold, but not what the time was worth: a $120 service that takes three hours
earns less per hour than a $50 one that takes one. It counts new clients, but not whether they come
back. It only looks back from today, so an owner can't look at December or compare a holiday week.
And the figures can't be taken out of the page.

## Proposed outcome

An owner can:

1. **See sales per booked hour** for each service and each provider.
2. **See how many new clients come back**, by the month of their first visit.
3. **Choose their own dates**, such as December 1 to December 31.
4. **See each product sold**, not only one "Products" line.
5. **Download** the figures by service, product and provider for the dates chosen.

## Decision this supports (data / model work)

Which services to promote, reprice or give less time, and whether to work on keeping new clients or
on finding more. Looked at about once a month.

## Problem type (data / model work)

Descriptive. Nothing is predicted, and a difference between two providers isn't explained.

## Current baseline

The page as published after pull request #34.

## Cost of being wrong (data / model work)

- Sales per hour too high or low: the owner raises the wrong price or drops a service that pays well.
- Return rate too low, because recent clients haven't had time to come back: the owner worries, or
  spends money, over nothing.
- Return rate too high: the owner misses that new clients leave.

## Affected users, data and systems

Shop owners with the Analytics plan. Reads appointments, sales, services, providers, opening hours,
survey invites and feedback. Changes none of them.

## Constraints

- Only the shop's owner gets this, with the Analytics plan, checked on the server. The download too.
- Dates are the shop's dates, on the shop's clock.
- Clients, visits and sales are counted by the rules already in R9 and R11.
- The download holds no client's name or contact details.
- No new AI calls, no new dependencies and no database change.

## Not in this change

- A monthly goal, warnings, and remembering who was contacted
- Profit per hour: expenses and pay aren't kept per service or provider
- The time an appointment really took: the app only knows the time that was booked
- Hours or time off per provider (back office, piece 5)
- An AI briefing for custom dates

## Success criteria

1. `scripts/check.sh` passes.
2. A checked-out 90-minute appointment that charged $90 for services counts as $60 per hour, for its
   service and its provider. Products, tax and tips don't count.
3. A client whose first visit was in a month counts as returned only after a second visit on a later
   day, within 60 days. One whose time isn't over yet isn't counted as lost.
4. For custom dates, every figure covers those whole days on the shop's clock, both ends included,
   also when the clocks change. The comparison is the same number of days just before.
5. A sale inside the dates that was voided after them isn't counted, and its appointment isn't
   counted twice.
6. The download has the same figures as the page for the same dates.
7. Someone who isn't the shop's owner, or has no Analytics plan, gets none of it from the server.
8. By hand in the preview: it reads well on a phone, in light and dark, and the file opens in a
   spreadsheet.

## Open questions

None.

## Decisions

- 2026-12-29, Michael: a new client counts as returned when they're back within 60 days.
