# Intent: correct numbers on the analytics page (analytics 1 of 3)

Branch: `analytics-correct-numbers` · Author: Michael (owner) · Date: 2026-12-28 · Status: accepted
Source: review of the analytics page, 2026-12-28

## Problem

Several figures on the analytics page are wrong, and the AI briefing repeats them. An owner can't
tell, because nothing looks broken:

1. **Recent appointments disappear.** The database hands over at most 1,000 rows at a time, and the
   page asks once, oldest first. In a test, a shop with 1,001 appointments in 12 months showed 900,
   and none in December. About 10 appointments a week is enough to reach this in the 12-month view.
2. **All walk-ins count as one person.** They're saved under the owner's account, so new, returning
   and top repeat clients are wrong for any shop that takes walk-ins.
3. **Capacity assumes one chair.** Everyone's booked time is compared with one person's open hours,
   so three providers who are each a third booked show as 100% full. Opening at 9:30 counts as 9:00.
4. **Cancelled visits and no-shows count.** They lower the average ticket per service and provider,
   and can make a client look like a returning one.
5. **Sales by service and provider use list prices**, not what was charged at checkout. Discounts and
   products are missing.
6. **Client names go to the AI service.** The briefing sends the names of the top repeat clients. It
   doesn't need them.

## Proposed outcome

An owner can trust every figure on the page: each one matches the shop's own records, for a busy shop
and a long range too. The page looks the same, apart from a few labels that say what is counted.

## Decision this supports (data / model work)

The owner decides on prices, opening hours, hiring and which clients to contact, weekly or monthly.
Changes 2 and 3 build new parts on these figures, so they have to be right first.

## Problem type (data / model work)

Descriptive. The AI briefing only explains figures it's given.

## Current baseline

The page as published on 2026-12-28.

## Cost of being wrong (data / model work)

- Too high (capacity, returning clients): the owner thinks the shop is full or clients are loyal, and
  doesn't act.
- Too low (recent appointments, average ticket): the owner sees a slump that didn't happen, and may
  cut prices or hours.

## Affected users, data and systems

Shop owners: the analytics page, its AI briefing and the Clients tab. It reads appointments, sales,
providers, opening hours, surveys and feedback. It doesn't change any of those records.

## Constraints

- Only the shop's owner sees the figures, checked on the server as now.
- Dates and hours follow the shop's clock. Money is whole cents.
- Quarantined feedback stays out of the ratings.
- No new dependencies and no database change.

## Not in this change

- A new layout: profit, looking ahead, what needs attention (change 2)
- Income per hour, new-client return rate, custom dates, download (change 3)
- Hours or time off per provider (back office, piece 5)

## Success criteria

1. `scripts/check.sh` passes.
2. A shop with more than 1,000 appointments shows all of them, including the latest month. The same
   goes for survey invites, feedback and the Clients tab.
3. Two walk-ins with different phone numbers are two clients. One who comes back is one returning client.
4. A shop with three active providers, each booked a third of its open hours, shows 33%. Half hours count.
5. A cancelled visit or no-show changes neither the average ticket nor who is returning.
6. For a checked-out appointment, service and provider sales are what the ticket charged, after
   discounts and before tax and tips. Voids and refunds are taken off, and nothing is counted twice.
7. What's sent to the AI service holds no client's name.
8. By hand in the preview: the page opens for a shop with data, in light and dark, on a phone.

## Open questions

None.

## Decisions

- 2026-12-28, Michael, for change 2: the page opens with one line on the month's money (received and
  profit), then "Fill the week": open hours in the coming days and overdue clients with contact
  links. Today's charts move below. The goal, warnings and income per hour come later.
