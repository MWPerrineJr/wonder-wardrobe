import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { keptLostSentence, moneySentence, type Sentence } from "./analytics-sentences.ts";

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
