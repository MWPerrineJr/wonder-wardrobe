import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { briefingSchema, reportSchema, reviewSchema } from "./ai-output-schemas.ts";

// Spec R25: the model's answer is parsed against these schemas. The fixtures stand in
// for model answers; no model is called.

const goodBriefing = {
  headline: "Bookings rose 18% to 92, led by Saturday colour appointments.",
  drivers: [
    {
      metric: "Bookings",
      movement: "Up 18%, from 78 to 92",
      cause: "Saturday 10:00–14:00 colour services with Jordan",
      tone: "positive",
    },
  ],
  actions: [
    {
      title: "Open a second Saturday colour chair",
      detail: "Saturday colour slots were 96% full. A second chair would take the overflow.",
      impact: "high",
      evidence: "96% of Saturday colour slots booked",
    },
  ],
  risks: ["No-shows rose from 3 to 6"],
};

const goodReview = {
  sentiment_label: "positive",
  sentiment_score: 0.72,
  emotion: "satisfied",
  urgency: "low",
  summary: "The customer liked the cut and the friendly welcome.",
  explanation: "Praise for the result and the staff, with no complaints.",
  key_phrases: ["great cut", "friendly welcome"],
  recommended_response: "Thank you for coming in! We're glad you liked the cut.",
  moderation: {
    authenticity_risk: 5,
    authenticity_flags: [],
    abuse_categories: [],
    abuse_severity: "none",
    reason: "A specific account of a real visit, with no harmful content.",
  },
};

const goodReport = {
  summary: "Customers praise the cuts and the welcome. Waiting times are the main complaint.",
  praise_themes: [{ theme: "Quality of cuts", mentions: 7, evidence: ["Best fade in town"] }],
  complaint_themes: [{ theme: "Waiting time", mentions: 3, evidence: ["Waited 25 minutes"] }],
  suggestions: [
    {
      title: "Text customers when running late",
      detail: "A short text when the chair runs 10 minutes behind.",
      impact: "medium",
      evidence: ["Waited 25 minutes"],
    },
  ],
};

function without<T extends object>(value: T, key: keyof T) {
  const copy = { ...value };
  delete copy[key];
  return copy;
}

describe("analytics briefing schema", () => {
  it("parses a known-good answer", () => {
    assert.deepEqual(briefingSchema.parse(goodBriefing), goodBriefing);
  });

  it("refuses an answer with no headline", () => {
    assert.equal(briefingSchema.safeParse(without(goodBriefing, "headline")).success, false);
  });

  it("refuses a driver tone outside the list", () => {
    const answer = { ...goodBriefing, drivers: [{ ...goodBriefing.drivers[0], tone: "great" }] };
    assert.equal(briefingSchema.safeParse(answer).success, false);
  });

  it("refuses an answer with no drivers or no actions", () => {
    assert.equal(briefingSchema.safeParse({ ...goodBriefing, drivers: [] }).success, false);
    assert.equal(briefingSchema.safeParse({ ...goodBriefing, actions: [] }).success, false);
  });
});

describe("review analysis schema", () => {
  it("parses a known-good answer", () => {
    assert.deepEqual(reviewSchema.parse(goodReview), goodReview);
  });

  it("refuses a sentiment outside the list", () => {
    assert.equal(
      reviewSchema.safeParse({ ...goodReview, sentiment_label: "ecstatic" }).success,
      false,
    );
  });

  it("refuses an unknown moderation flag", () => {
    const moderation = { ...goodReview.moderation, authenticity_flags: ["too_positive"] };
    assert.equal(reviewSchema.safeParse({ ...goodReview, moderation }).success, false);
  });

  it("refuses an answer with no moderation", () => {
    assert.equal(reviewSchema.safeParse(without(goodReview, "moderation")).success, false);
  });
});

describe("shop report schema", () => {
  it("parses a known-good answer", () => {
    assert.deepEqual(reportSchema.parse(goodReport), goodReport);
  });

  it("refuses an answer with no summary", () => {
    assert.equal(reportSchema.safeParse(without(goodReport, "summary")).success, false);
  });

  it("refuses a suggestion impact outside the list", () => {
    const answer = {
      ...goodReport,
      suggestions: [{ ...goodReport.suggestions[0], impact: "huge" }],
    };
    assert.equal(reportSchema.safeParse(answer).success, false);
  });

  it("refuses a theme whose mentions isn't a number", () => {
    const answer = {
      ...goodReport,
      praise_themes: [{ ...goodReport.praise_themes[0], mentions: "seven" }],
    };
    assert.equal(reportSchema.safeParse(answer).success, false);
  });
});
