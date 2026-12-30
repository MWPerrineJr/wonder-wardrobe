# Intent: charts an owner can read at a glance

Branch: `analytics-charts` · Author: Michael (owner) · Date: 2026-12-30 · Status: accepted
Source: review of the analytics page, 2026-12-29. Mockups approved by Michael on 2026-12-30:
https://claude.ai/artifact/Q5Rvkdq8sDyaqStY8JXcWT

## Problem

The top of the analytics page says what to do. The charts under "Your numbers" still leave the owner
to work out what they mean, and some mislead:

- The money chart is a smooth curve. It draws money between days, also on days the shop was closed.
- "Appointments by day" promises a lost-booking rate that isn't drawn. A second chart has it.
- Services have a chart and a table that say the same. Providers have a ring, which is hard to compare.
- The peak hours chart has shades and no numbers, and counts when appointments start. A two-hour color
  at 1 pm leaves 2 pm looking free.
- Someone who left at the payment page counts as a cancelled appointment.

## Proposed outcome

Each chart opens with one sentence that says what it shows, and the owner can:

1. See what came in each day, and whether it's more or less than the period before.
2. See kept and lost appointments in one chart, with what the lost ones were worth.
3. Compare services, and providers, in one kind of table that sorts by any column.
4. See how full each opening hour is, and which is the emptiest.
5. Read ratings, and new and returning clients, without a ring or a second list.

## Decision this supports (data / model work)

Which hours to fill, whether lost appointments are worth a reminder or a deposit, and which services to
promote. Looked at about once a month.

## Problem type (data / model work)

Descriptive. The sentences say what happened, never why.

## Current baseline

The page as published after pull request #38.

## Cost of being wrong (data / model work)

- An hour shown emptier than it is: the owner discounts time that already sells.
- Lost appointments overstated: the owner asks for deposits that put clients off.
- A sentence drawn from two or three appointments: the owner acts on chance.

## Affected users, data and systems

Shop owners with the Analytics plan. Reads what the page already reads, plus each appointment's payment
status. Changes no records.

## Constraints

- The sentences come from fixed rules, not from AI.
- Dates and hours are on the shop's clock.
- Nothing is told by color alone, and text can be read in light and dark.
- No database change, no new dependency and no new AI calls.
- Each part of the page still loads on its own.

## Not in this change

- The cards with the main figures, "Fill the week", the download and the AI briefing's design
- Rebooking rate by provider, a monthly goal, what no-shows cost over time, warnings
- Hours or time off per provider

## Success criteria

1. `scripts/check.sh` passes.
2. A day without money has no bar, and the two totals under the chart equal the "Received" card and the
   figure it's compared with.
3. A cancelled $40 appointment and a $60 no-show read as 2 lost, worth $100. A booking left at the
   payment page is in none of the page's figures.
4. A 90-minute appointment at 1:30 pm fills half of 1 pm and all of 2 pm, for one provider on a day that
   comes once. With two providers it's half of that.
5. Every sentence has a test for no data, too little data, one, and a tie.
6. Both tables sort by each column, by keyboard too, and say which column they're sorted by.
7. On a phone the tables show the name, sales and per hour without swiping. Sideways they show the rest.
8. If new-client figures fail to load, the rest still shows, and the other way round.
9. The calendar icon in date fields can be seen in dark mode.
10. Looked at in light and dark, at phone and computer width, beside the mockups.

## Open questions

None.

## Decisions

- Under the money chart are two totals, not the earlier period's bars behind this one's. 30 days isn't a
  whole number of weeks, so those bars would compare a Tuesday with a Sunday (Michael, 2026-12-30).
- On a phone the tables show two columns of figures (Michael, 2026-12-30).
