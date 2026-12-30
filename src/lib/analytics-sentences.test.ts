import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clientsSentence,
  emptiestHour,
  hoursSentence,
  keptLostSentence,
  moneySentence,
  ratingsSentence,
  salesSentence,
  type Sentence,
} from "./analytics-sentences.ts";

const text = (sentence: Sentence) => sentence.join("");

describe("moneySentence", () => {
  const day = (bucket: string, dollars: number) => ({
    bucket,
    revenueCollectedCents: dollars * 100,
  });
  const says = (input: Partial<Parameters<typeof moneySentence>[0]>) =>
    text(
      moneySentence({
        received: { current: 80_000, previous: 70_000 },
        days: 30,
        granularity: "day",
        series: [day("2026-12-11", 200), day("2026-12-12", 600), day("2026-12-13", 0)],
        ...input,
      }),
    );

  it("compares with the period before and names the best day", () => {
    assert.equal(
      says({}),
      "You received $800, $100 more than in the 30 days before. Your best day was Saturday, December 12.",
    );
  });

  it("says less, the same, or that nothing came in before", () => {
    const start = (previous: number) =>
      says({ received: { current: 80_000, previous }, series: [] });
    assert.equal(start(80_050), "You received $800, $0.50 less than in the 30 days before.");
    assert.equal(start(80_000), "You received $800, the same as in the 30 days before.");
    assert.equal(start(0), "You received $800. Nothing came in during the 30 days before.");
  });

  it("speaks of one day when that's the range", () => {
    assert.match(says({ days: 1, series: [] }), /\$100 more than on the day before\.$/);
    assert.match(
      says({ days: 1, series: [], received: { current: 100, previous: 0 } }),
      /Nothing came in on the day before\.$/,
    );
  });

  it("names a week by its first day, and a month by its name", () => {
    const series = [day("2026-11-01", 200), day("2026-12-07", 600)];
    assert.match(says({ granularity: "week", series }), /best week started on December 7\.$/);
    assert.match(says({ granularity: "month", series }), /best month was December 2026\.$/);
  });

  it("names no best day when there's only one with money, or two that tie", () => {
    assert.match(says({ series: [day("2026-12-12", 800)] }), /30 days before\.$/);
    const tie = [day("2026-12-11", 400), day("2026-12-12", 400), day("2026-12-13", 1)];
    assert.match(says({ series: tie }), /30 days before\.$/);
  });

  it("says when nothing came in, or more went back than came in", () => {
    const says0 = (current: number, previous: number) =>
      says({ received: { current, previous }, series: [day("2026-12-12", current / 100)] });
    assert.equal(says0(0, 0), "No money came in.");
    assert.equal(says0(0, 70_000), "No money came in. In the 30 days before it was $700.");
    assert.equal(says0(-2_000, 0), "You gave back $20 more than you received.");
  });
});

describe("keptLostSentence", () => {
  const says = (total: number, cancelled: number, noShow: number, cents = 66_500) =>
    text(keptLostSentence({ total, lost: { cancelled, noShow, cents } }));

  it("says how many were lost, what they were worth and how", () => {
    assert.equal(
      says(156, 9, 5),
      "You lost 14 of 156 appointments (9%), worth $665 at list prices: 9 were cancelled and 5 didn't show up.",
    );
  });

  it("leaves out what didn't happen, and fits one", () => {
    assert.match(says(20, 1, 0), /^You lost 1 of 20 .*: it was cancelled\.$/);
    assert.match(says(20, 0, 1), /^You lost 1 of 20 .*: it was a no-show\.$/);
    assert.match(says(20, 3, 0), /: all were cancelled\.$/);
    assert.match(says(20, 0, 3), /: all were no-shows\.$/);
    assert.match(says(20, 1, 1), /: 1 was cancelled and 1 didn't show up\.$/);
  });

  it("gives no share of a handful", () => {
    assert.match(says(9, 1, 0), /^You lost 1 of 9 appointments, worth/);
    assert.match(says(10, 1, 0), /^You lost 1 of 10 appointments \(10%\), worth/);
    assert.match(says(1, 1, 0), /^You lost your only appointment, worth/);
  });

  it("never rounds a loss down to nothing, or up to everything", () => {
    assert.match(says(1000, 1, 0), /\(less than 1%\)/);
    assert.match(says(1000, 999, 0), /\(99%\)/);
  });

  it("says so when none were lost, or there were none", () => {
    assert.equal(says(12, 0, 0, 0), "Nobody cancelled or missed any of your 12 appointments.");
    assert.equal(says(1, 0, 0, 0), "Your only appointment wasn't cancelled or missed.");
    assert.equal(says(0, 0, 0, 0), "No appointments.");
  });
});

describe("salesSentence", () => {
  const row = (name: string, dollars: number, sold: number, perHour: number | null = null) => ({
    id: name,
    name,
    sold,
    cents: dollars * 100,
    centsPerHour: perHour === null ? null : perHour * 100,
  });
  const says = (...rows: ReturnType<typeof row>[]) => text(salesSentence(rows));

  it("names who brought in the most, and who earned the most per hour", () => {
    assert.equal(
      says(row("Haircut", 2480, 62, 53), row("Beard trim", 775, 31, 75), row("Products", 294, 15)),
      "Haircut brought in the most, $2,480. Beard trim earned the most for each booked hour, $75.",
    );
  });

  it("says it once when that's the same one", () => {
    assert.equal(
      says(row("Color", 2000, 14, 80), row("Haircut", 900, 20, 50)),
      "Color brought in the most, $2,000, and the most for each booked hour, $80.",
    );
  });

  it("compares hours only between those sold a few times", () => {
    const most = "Haircut brought in the most, $900.";
    assert.equal(says(row("Haircut", 900, 20, 50), row("Color", 290, 2, 100)), most);
    assert.equal(says(row("Haircut", 900, 20, 50), row("Products", 90, 9)), most);
    // Fewer than ten sold in all.
    assert.equal(says(row("Haircut", 900, 4, 50), row("Color", 290, 5, 100)), most);
    // Two that tie.
    assert.equal(says(row("Haircut", 900, 20, 50), row("Color", 290, 5, 50)), most);
  });

  it("fits one, a tie, and nothing sold", () => {
    assert.equal(says(row("Haircut", 900, 20, 50)), "Haircut brought in all of it, $900.");
    assert.equal(
      says(row("Haircut", 900, 20), row("Color", 0, 0)),
      "Haircut brought in all of it, $900.",
    );
    assert.equal(
      says(row("Haircut", 400, 4), row("Color", 400, 4)),
      "Together they brought in $800.",
    );
    assert.equal(says(row("Haircut", 0, 0)), "Nothing was sold.");
    assert.equal(says(), "Nothing was sold.");
    assert.equal(says(row("Haircut", -40, 0)), "$40 more was refunded than sold.");
  });

  it("never names the sales that nobody made", () => {
    const unassigned = { ...row("Unassigned", 5000, 40, 90), id: "unassigned" };
    assert.equal(
      says(unassigned, row("Marcus", 900, 20, 50), row("Dana", 800, 20, 60)),
      "Marcus brought in the most, $900. Dana earned the most for each booked hour, $60.",
    );
    assert.equal(says(unassigned, row("Marcus", 900, 20, 50)), "Marcus brought in $900 of $5,900.");
    assert.equal(says(unassigned), "Together they brought in $5,000.");
  });
});

describe("hoursSentence", () => {
  const [TUESDAY, SATURDAY] = [2, 6];
  const hour = (weekday: number, at: number, fullPct: number, openMinutes = 60) => ({
    weekday,
    hour: at,
    fullPct,
    openMinutes,
  });
  const says = (hours: ReturnType<typeof hour>[], kept = 10) => text(hoursSentence(hours, kept));

  it("names the emptiest and the fullest hour", () => {
    const hours = [hour(TUESDAY, 14, 7.2), hour(TUESDAY, 12, 40), hour(SATURDAY, 11, 78)];
    assert.equal(
      says(hours),
      "Your emptiest hour is Tuesday at 2 pm, 7% full. The fullest is Saturday at 11 am, 78%.",
    );
    assert.equal(emptiestHour(hours, 10), hours[0]);
  });

  it("names the emptiest day when hours look equally empty", () => {
    // 0.1% and 0.4% both read as 0%, so neither is the emptiest.
    const hours = [
      hour(TUESDAY, 9, 0.1),
      hour(TUESDAY, 10, 0.4),
      hour(SATURDAY, 9, 0.2),
      hour(SATURDAY, 12, 60),
    ];
    assert.equal(
      says(hours),
      "Your emptiest day is Tuesday, 0% full. The fullest hour is Saturday at 12 pm, 60%.",
    );
    assert.equal(emptiestHour(hours, 10), null);
  });

  it("weighs a day's hours by how long they're open", () => {
    const hours = [
      hour(TUESDAY, 9, 0, 30),
      hour(TUESDAY, 10, 60),
      hour(SATURDAY, 9, 0),
      hour(SATURDAY, 10, 50),
    ];
    assert.match(says(hours), /^Your emptiest day is Saturday, 25% full\./);
  });

  it("gives the whole when the days tie too, without calling the hours alike", () => {
    const even = [hour(TUESDAY, 9, 20), hour(SATURDAY, 9, 20)];
    assert.equal(says(even), "Your open hours were 20% full.");
    const oneDay = [hour(TUESDAY, 9, 0), hour(TUESDAY, 10, 0), hour(TUESDAY, 11, 60)];
    assert.equal(
      says(oneDay),
      "Your open hours were 20% full. The fullest is Tuesday at 11 am, 60%.",
    );
  });

  it("compares nothing when only one hour is open", () => {
    const only = [hour(TUESDAY, 9, 50)];
    assert.equal(says(only), "Your open hours were 50% full.");
    assert.equal(emptiestHour(only, 10), null);
  });

  it("names none before there are ten appointments, or without opening hours", () => {
    const hours = [hour(TUESDAY, 9, 0), hour(TUESDAY, 10, 50)];
    assert.equal(says(hours, 9), "It takes 10 appointments to say which hours are empty.");
    assert.equal(emptiestHour(hours, 9), null);
    assert.equal(says([], 20), "You weren't open on these dates.");
  });
});

describe("ratingsSentence", () => {
  const says = (...counts: number[]) =>
    text(ratingsSentence(counts.map((count, i) => ({ rating: i + 1, count }))));

  it("gives the average and how many were good", () => {
    assert.equal(
      says(0, 1, 3, 9, 31),
      "Your average is 4.6 out of 5. 40 of 44 ratings were 4 or 5 stars.",
    );
  });

  it("fits one, all, none and no ratings", () => {
    assert.equal(says(0, 0, 0, 1, 0), "Your only rating is 4 out of 5.");
    assert.match(says(0, 0, 0, 0, 3), /^Your average is 5\.0 out of 5\. All 3 ratings were 4/);
    assert.match(says(2, 1, 0, 0, 0), /None of the 3 ratings were 4 or 5 stars\.$/);
    assert.equal(says(0, 0, 0, 0, 0), "No ratings yet.");
  });

  it("never rounds up to a perfect average", () => {
    assert.match(says(0, 0, 0, 1, 99), /^Your average is 4\.9 out of 5\./);
  });
});

describe("clientsSentence", () => {
  const mix = (newCustomers: number, returningCustomers: number) => ({
    newCustomers,
    returningCustomers,
  });
  const month = (name: string, newClients: number, decided: number, returned: number) => ({
    month: name,
    newClients,
    decided,
    returned,
  });
  const says = (input: Partial<Parameters<typeof clientsSentence>[0]>) =>
    text(clientsSentence({ mix: null, days: 30, months: null, ...input }));

  it("says who was new, and how many came back of the last month that's decided", () => {
    const months = [month("2026-11", 16, 4, 3), month("2026-10", 21, 21, 12)];
    assert.equal(
      says({ mix: mix(19, 83), months }),
      "Of 102 clients in these 30 days, 19 were new and 83 had visited before. 12 of October's 21 new clients were back within 60 days.",
    );
  });

  it("fits one of each, only new, only returning, one client and none", () => {
    assert.match(
      says({ mix: mix(1, 1) }),
      /^Of 2 clients .*, 1 was new and 1 had visited before\.$/,
    );
    assert.equal(says({ mix: mix(3, 0) }), "All 3 clients in these 30 days were new.");
    assert.equal(says({ mix: mix(0, 3) }), "All 3 clients in these 30 days had visited before.");
    assert.equal(says({ mix: mix(1, 0), days: 1 }), "Your only client on this day was new.");
    assert.equal(says({ mix: mix(0, 1) }), "Your only client in these 30 days had visited before.");
    assert.equal(says({ mix: mix(0, 0) }), "No clients in these 30 days.");
  });

  it("fits a month with one new client, and one where none or all came back", () => {
    assert.equal(
      says({ months: [month("2026-10", 1, 1, 1)] }),
      "October's only new client was back within 60 days.",
    );
    assert.equal(
      says({ months: [month("2026-10", 1, 1, 0)] }),
      "October's only new client wasn't back within 60 days.",
    );
    assert.equal(
      says({ months: [month("2026-10", 5, 5, 0)] }),
      "None of October's 5 new clients were back within 60 days.",
    );
    assert.equal(
      says({ months: [month("2026-10", 6, 6, 6)] }),
      "All 6 of October's new clients were back within 60 days.",
    );
  });

  it("leaves out what didn't load or can't be told yet", () => {
    assert.equal(says({}), "");
    assert.equal(says({ months: [month("2026-12", 5, 0, 0)] }), "");
  });
});
