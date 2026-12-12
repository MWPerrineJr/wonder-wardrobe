import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  AI_QUARANTINE_SCORE,
  applyAbusePolicy,
  hasHiddenText,
  isModerationEnforced,
  moderationColumns,
  nextQuarantineState,
  normalizeModeration,
  redactContactDetails,
  shouldQuarantine,
  type Moderation,
} from "./feedback-moderation.ts";

const clean: Moderation = {
  authenticity_risk: 5,
  authenticity_flags: [],
  abuse_categories: [],
  abuse_severity: "none",
  reason: "Specific account of a real visit.",
};

describe("shouldQuarantine", () => {
  it("holds back on a strong rule score alone", () => {
    assert.equal(shouldQuarantine(50, null), true);
    assert.equal(shouldQuarantine(50, 0), true);
  });

  it("holds back on a strong AI score alone", () => {
    assert.equal(shouldQuarantine(0, 70), true);
    assert.equal(shouldQuarantine(0, 69), false);
  });

  it("holds back when a weak rule signal and a medium AI signal agree", () => {
    assert.equal(shouldQuarantine(25, 50), true);
    assert.equal(shouldQuarantine(24, 50), false);
    assert.equal(shouldQuarantine(25, 49), false);
  });

  it("does not hold back before the AI has run unless the rules are strong", () => {
    assert.equal(shouldQuarantine(40, null), false);
  });
});

describe("nextQuarantineState", () => {
  const row = { fraud_score: 0, is_quarantined: false, owner_reviewed_at: null };

  it("changes nothing in shadow mode", () => {
    assert.equal(nextQuarantineState(row, 95, false), null);
  });

  it("holds back a high AI score when enforced", () => {
    assert.equal(nextQuarantineState(row, 95, true), true);
  });

  it("never overrides an owner decision", () => {
    assert.equal(
      nextQuarantineState({ ...row, owner_reviewed_at: "2026-12-01T00:00:00Z" }, 95, true),
      null,
    );
  });

  it("never releases a row the rules already held back", () => {
    assert.equal(
      nextQuarantineState(
        { fraud_score: 60, is_quarantined: true, owner_reviewed_at: null },
        0,
        true,
      ),
      null,
    );
  });

  it("returns null when the state would not change", () => {
    assert.equal(nextQuarantineState(row, 10, true), null);
  });
});

describe("isModerationEnforced", () => {
  it("is shadow mode unless explicitly set to true", () => {
    assert.equal(isModerationEnforced(undefined), false);
    assert.equal(isModerationEnforced("1"), false);
    assert.equal(isModerationEnforced("true"), true);
    assert.equal(isModerationEnforced(" TRUE "), true);
  });
});

describe("normalizeModeration", () => {
  it("clamps the risk score and trims the reason", () => {
    const out = normalizeModeration({
      ...clean,
      authenticity_risk: 140.6,
      reason: `  ${"x".repeat(400)} `,
    });
    assert.equal(out.authenticity_risk, 100);
    assert.equal(out.reason.length, 200);
    assert.equal(normalizeModeration({ ...clean, authenticity_risk: -3 }).authenticity_risk, 0);
    assert.equal(
      normalizeModeration({ ...clean, authenticity_risk: Number.NaN }).authenticity_risk,
      0,
    );
  });

  it("deduplicates flags and categories", () => {
    const out = normalizeModeration({
      ...clean,
      authenticity_flags: ["spam_promo", "spam_promo"],
      abuse_categories: ["harassment", "harassment"],
      abuse_severity: "low",
    });
    assert.deepEqual(out.authenticity_flags, ["spam_promo"]);
    assert.deepEqual(out.abuse_categories, ["harassment"]);
  });

  it("raises the risk to the hold-back score when the text is not a review", () => {
    for (const flag of ["spam_promo", "wrong_business", "gibberish"] as const) {
      const out = normalizeModeration({
        ...clean,
        authenticity_risk: 20,
        authenticity_flags: [flag],
      });
      assert.equal(out.authenticity_risk, AI_QUARANTINE_SCORE, flag);
    }
    const high = normalizeModeration({
      ...clean,
      authenticity_risk: 95,
      authenticity_flags: ["gibberish"],
    });
    assert.equal(high.authenticity_risk, 95);
  });

  it("leaves generic praise at the model's score", () => {
    const out = normalizeModeration({
      ...clean,
      authenticity_risk: 20,
      authenticity_flags: ["generic_template"],
    });
    assert.equal(out.authenticity_risk, 20);
  });

  it("keeps severity consistent with the categories", () => {
    assert.equal(normalizeModeration({ ...clean, abuse_severity: "high" }).abuse_severity, "none");
    assert.equal(
      normalizeModeration({ ...clean, abuse_categories: ["hate"], abuse_severity: "none" })
        .abuse_severity,
      "low",
    );
  });
});

describe("applyAbusePolicy", () => {
  const review = { urgency: "low" as const, recommended_response: "Thanks for visiting!" };

  it("leaves clean feedback alone", () => {
    assert.deepEqual(applyAbusePolicy(review, clean), review);
  });

  it("raises threats and self harm to high urgency", () => {
    for (const category of ["threat", "self_harm"] as const) {
      const out = applyAbusePolicy(review, {
        ...clean,
        abuse_categories: [category],
        abuse_severity: "high",
      });
      assert.equal(out.urgency, "high");
      assert.equal(out.recommended_response, null);
    }
  });

  it("drops the drafted reply for abusive or manipulative text", () => {
    const out = applyAbusePolicy(review, {
      ...clean,
      abuse_categories: ["prompt_injection"],
      abuse_severity: "low",
    });
    assert.equal(out.recommended_response, null);
    assert.equal(out.urgency, "low");
  });

  it("keeps the drafted reply when only contact details were shared", () => {
    const out = applyAbusePolicy(review, {
      ...clean,
      abuse_categories: ["pii_exposed"],
      abuse_severity: "low",
    });
    assert.equal(out.recommended_response, review.recommended_response);
  });
});

describe("moderationColumns", () => {
  it("maps the AI result onto database columns", () => {
    assert.deepEqual(
      moderationColumns({ ...clean, authenticity_risk: 80, authenticity_flags: ["spam_promo"] }),
      {
        ai_fraud_score: 80,
        ai_fraud_flags: ["spam_promo"],
        abuse_categories: [],
        abuse_severity: "none",
        moderation_reason: clean.reason,
      },
    );
  });
});

describe("hasHiddenText", () => {
  it("hides harassment, threats, hate and sexual content but not contact details", () => {
    assert.equal(hasHiddenText(["harassment"]), true);
    assert.equal(hasHiddenText(["threat"]), true);
    assert.equal(hasHiddenText(["pii_exposed"]), false);
    assert.equal(hasHiddenText([]), false);
  });
});

describe("redactContactDetails", () => {
  it("removes email addresses and phone numbers", () => {
    assert.equal(
      redactContactDetails("Call Dana at (555) 123-4567 or dana@example.com"),
      "Call Dana at [phone] or [email]",
    );
    assert.equal(redactContactDetails("+44 20 7946 0958 works"), "[phone] works");
  });

  it("leaves prices, dates and short numbers alone", () => {
    const text = "Paid $45 on 12/01, waited 10 - 15 minutes, 5 stars";
    assert.equal(redactContactDetails(text), text);
  });
});
