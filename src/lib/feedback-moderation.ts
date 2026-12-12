// Moderation policy for customer feedback (surveys and every other source).
// Pure functions with no server imports so the enrich job, the AI report and the
// owner UI share one definition, and node --test can cover it directly.

export const AUTHENTICITY_FLAGS = [
  "spam_promo",
  "wrong_business",
  "generic_template",
  "competitor_attack",
  "incentivized",
  "gibberish",
] as const;

export const ABUSE_CATEGORIES = [
  "harassment",
  "threat",
  "hate",
  "sexual",
  "self_harm",
  "pii_exposed",
  "prompt_injection",
] as const;

export const ABUSE_SEVERITIES = ["none", "low", "high"] as const;

export type AuthenticityFlag = (typeof AUTHENTICITY_FLAGS)[number];
export type AbuseCategory = (typeof ABUSE_CATEGORIES)[number];
export type AbuseSeverity = (typeof ABUSE_SEVERITIES)[number];

export type Moderation = {
  authenticity_risk: number;
  authenticity_flags: AuthenticityFlag[];
  abuse_categories: AbuseCategory[];
  abuse_severity: AbuseSeverity;
  reason: string;
};

// Rule score comes from the score_feedback_fraud trigger; AI score from the
// enrich job. Either strong signal alone holds a review back; two weaker
// signals must agree so one noisy check cannot suppress a genuine review.
export const RULE_QUARANTINE_SCORE = 50;
export const AI_QUARANTINE_SCORE = 70;
export const RULE_CORROBORATE_SCORE = 25;
export const AI_CORROBORATE_SCORE = 50;

const MAX_RISK = 100;
const REASON_MAX_LENGTH = 200;
const MIN_PHONE_DIGITS = 7;

// These flags mean the text is not a review of this shop, so the risk must be
// high enough to hold it back. Eval: the model flagged an oil-change review as
// wrong_business yet scored it 20. generic_template stays out: real customers write it.
const NOT_A_REVIEW_FLAGS: ReadonlySet<string> = new Set([
  "spam_promo",
  "wrong_business",
  "gibberish",
]);

// The owner must see these quickly whatever urgency the model picked.
const URGENT_CATEGORIES: ReadonlySet<string> = new Set(["threat", "self_harm"]);

// Collapsed in the owner UI and kept out of AI report quotes.
const HIDDEN_TEXT_CATEGORIES: ReadonlySet<string> = new Set([
  "harassment",
  "threat",
  "hate",
  "sexual",
]);

// No AI-drafted reply: the owner should answer these personally, and injected
// text could steer the draft.
const NO_DRAFT_CATEGORIES: ReadonlySet<string> = new Set([
  ...HIDDEN_TEXT_CATEGORIES,
  "self_harm",
  "prompt_injection",
]);

export function normalizeModeration(raw: Moderation): Moderation {
  const flags = [...new Set(raw.authenticity_flags)];
  const modelRisk = Number.isFinite(raw.authenticity_risk) ? Math.round(raw.authenticity_risk) : 0;
  const riskFloor = flags.some((f) => NOT_A_REVIEW_FLAGS.has(f)) ? AI_QUARANTINE_SCORE : 0;
  const risk = Math.max(riskFloor, Math.min(MAX_RISK, modelRisk));
  const categories = [...new Set(raw.abuse_categories)];
  let severity: AbuseSeverity = raw.abuse_severity;
  if (categories.length === 0) severity = "none";
  else if (severity === "none") severity = "low";

  return {
    authenticity_risk: risk,
    authenticity_flags: flags,
    abuse_categories: categories,
    abuse_severity: severity,
    reason: raw.reason.trim().slice(0, REASON_MAX_LENGTH),
  };
}

export function shouldQuarantine(ruleScore: number, aiScore: number | null): boolean {
  if (ruleScore >= RULE_QUARANTINE_SCORE) return true;
  if (aiScore === null) return false;
  if (aiScore >= AI_QUARANTINE_SCORE) return true;
  return ruleScore >= RULE_CORROBORATE_SCORE && aiScore >= AI_CORROBORATE_SCORE;
}

/**
 * The quarantine value to write after AI review, or null to leave the row as is.
 * Shadow mode and owner decisions both leave it unchanged.
 */
export function nextQuarantineState(
  row: { fraud_score: number; is_quarantined: boolean; owner_reviewed_at: string | null },
  aiScore: number,
  enforce: boolean,
): boolean | null {
  if (!enforce || row.owner_reviewed_at) return null;
  const next = shouldQuarantine(row.fraud_score, aiScore);
  return next === row.is_quarantined ? null : next;
}

export function isModerationEnforced(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}

export function hasHiddenText(categories: readonly string[]): boolean {
  return categories.some((c) => HIDDEN_TEXT_CATEGORIES.has(c));
}

export function applyAbusePolicy<U extends string>(
  review: { urgency: U; recommended_response: string | null },
  moderation: Moderation,
): { urgency: U | "high"; recommended_response: string | null } {
  const categories = moderation.abuse_categories;
  return {
    urgency: categories.some((c) => URGENT_CATEGORIES.has(c)) ? "high" : review.urgency,
    recommended_response: categories.some((c) => NO_DRAFT_CATEGORIES.has(c))
      ? null
      : review.recommended_response,
  };
}

export function moderationColumns(moderation: Moderation) {
  return {
    ai_fraud_score: moderation.authenticity_risk,
    ai_fraud_flags: moderation.authenticity_flags,
    abuse_categories: moderation.abuse_categories,
    abuse_severity: moderation.abuse_severity,
    moderation_reason: moderation.reason,
  };
}

/** Strip email addresses and phone numbers before text leaves for an AI report. */
export function redactContactDetails(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\+?\(?\d[\d\s().-]{5,}\d/g, (match) =>
      match.replace(/\D/g, "").length >= MIN_PHONE_DIGITS ? "[phone]" : match,
    );
}
