# Intent: a clearer analytics page (analytics 2 of 3)

Branch: `analytics-clear-page` · Author: Michael (owner) · Date: 2026-12-28 · Status: accepted
Source: review of the analytics page, 2026-12-28, and the decision in `analytics-correct-numbers`

## Problem

The figures are right since change 1, but the page only looks back. It opens with an AI text, six
figures and eight charts, and leaves the owner to work out what to do. Profit is on another page. What
an owner can still change, the empty hours in the coming days, isn't shown anywhere, and the clients
who could fill them are on a separate tab.

## Proposed outcome

An owner opens the page on a Monday morning and knows within a few seconds:

1. **How the month is going:** received and profit so far.
2. **Where the empty hours are** in the next 7 days.
3. **Who to contact to fill them:** clients who are overdue, each with a button to email or text them.

Today's charts and the AI briefing stay, below that.

## Decision this supports (data / model work)

Who to contact this week, and for which days.

## Problem type (data / model work)

Descriptive. Nothing is predicted: open hours are counted, and "overdue" is a fixed rule.

## Current baseline

The page as published on 2026-12-28 (pull request #33).

## Cost of being wrong (data / model work)

- Too many open hours: the owner invites clients for time that isn't free, and they can't book it.
- Too few: the owner leaves the time empty.
- A client shown as overdue who already has an appointment: an awkward message.

## Affected users, data and systems

Shop owners with a plan. The page reads appointments, opening hours, providers, sales, expenses and
clients' contact details. Opening it adds the repeating expenses that are due, as By month does.

## Constraints

- Only the shop's owner sees this, checked on the server. It's part of the Analytics plan.
- The owner sends each message from their own email or phone. The app never does (R11).
- Open time follows booking's own rules and the shop's clock.
- The month's figures are the ones in Sales → By month (R33), not a second calculation.
- No client's name or contact details go to the AI service.
- No new dependencies and no database change.

## Not in this change

- A monthly goal, warnings, income per hour (later, decided 2026-12-28)
- Remembering who was contacted: it needs a new record. Until then a client stays listed until they book
- Hours or time off per provider (back office, piece 5)
- Custom dates and a download (change 3)

## Success criteria

1. `scripts/check.sh` passes.
2. The page opens with the month's received and profit, equal to Sales → By month.
3. For each of the next 7 days, the page shows the open hours left: opening hours for each active
   provider, less what's booked. Closed days say so, and today counts only what's left of it.
4. An unpaid booking whose hold ran out, a cancellation and time outside opening hours don't take up
   open hours.
5. Overdue clients are the ones the Clients tab lists under "Needs a recall". Each has a link that
   opens an email or text with the message filled in.
6. Someone who isn't the shop's owner, or has no Analytics plan, gets none of it from the server.
7. If one part can't load, the rest of the page still works.
8. By hand in the preview: the page reads well on a phone, in light and dark.

## Open questions

None. The choices to check are in plan.md.
