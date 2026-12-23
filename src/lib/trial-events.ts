import { TRIAL_DAYS } from "./trial.ts";

export type TrialEvent =
  | "signup_trial_started"
  | "stripe_trial_started"
  | "converted_paid"
  | "past_due"
  | "canceled"
  | "lifetime"
  | "backfilled";

export type TrialSource = "none" | "signup" | "stripe";

export const TRIAL_EVENT_LABEL: Record<TrialEvent, string> = {
  signup_trial_started: "Signup trial started",
  stripe_trial_started: "Checkout trial started",
  converted_paid: "Converted to paid",
  past_due: "Payment past due",
  canceled: "Canceled",
  lifetime: "Lifetime access granted",
  backfilled: "Recorded from existing signup",
};

export const TRIAL_SOURCE_LABEL: Record<TrialSource, string> = {
  none: "—",
  signup: "Signup",
  stripe: "Paid",
};

/** End of the recorded signup-side trial window (tracking only; access still needs checkout). */
export function signupTrialEndsAt(signedUpAt: string | Date): string {
  const start = signedUpAt instanceof Date ? signedUpAt : new Date(signedUpAt);
  return new Date(start.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Stripe rejects a trial that ends less than 48 hours from now. The extra hour
 * covers the time between working out the end and Stripe checking it.
 */
const MIN_TRIAL_LEAD_MS = 49 * 60 * 60 * 1000;

/**
 * Stripe's payment form rounds the days left down, so a new shop saw "29 days
 * free" right after we promised 30. A free extra day makes the two agree.
 */
const EXTRA_FREE_DAY_MS = 24 * 60 * 60 * 1000;

export type StripeTrialAnchor =
  { trialEndUnix: number; daysLeft: number } | { trialEndUnix: null; reason: "elapsed" };

/**
 * Anchor the paid trial to the day the shop signed up, so the free trial
 * cannot be extended by delaying checkout. In its last hours the trial is
 * stretched to Stripe's minimum, so nobody is charged before the date they were
 * told. Returns no trial once the window is gone.
 */
export function stripeTrialEndFromSignup(
  signedUpAt: string | Date | null | undefined,
  now: Date = new Date(),
): StripeTrialAnchor {
  if (!signedUpAt) return { trialEndUnix: null, reason: "elapsed" };
  return trialAnchorEndingAt(new Date(signupTrialEndsAt(signedUpAt)).getTime(), now);
}

/**
 * Trial for checkout: the signup trial, or, for a shop that predates paid-only,
 * its free notice window if that ends later. Subscribing early then starts
 * billing after the free window ends instead of losing the remaining free days.
 */
export function checkoutTrialEnd(
  signedUpAt: string | Date | null | undefined,
  freeUntil: string | null | undefined,
  now: Date = new Date(),
): StripeTrialAnchor {
  const signup = stripeTrialEndFromSignup(signedUpAt, now);
  if (!freeUntil) return signup;
  const free = trialAnchorEndingAt(new Date(freeUntil).getTime(), now);
  if (free.trialEndUnix === null) return signup;
  if (signup.trialEndUnix === null || free.trialEndUnix > signup.trialEndUnix) return free;
  return signup;
}

function trialAnchorEndingAt(endMs: number, now: Date): StripeTrialAnchor {
  if (!Number.isFinite(endMs)) return { trialEndUnix: null, reason: "elapsed" };
  const remaining = endMs - now.getTime();
  if (remaining <= 0) return { trialEndUnix: null, reason: "elapsed" };
  const billingStartsMs = Math.max(endMs + EXTRA_FREE_DAY_MS, now.getTime() + MIN_TRIAL_LEAD_MS);
  return {
    trialEndUnix: Math.floor(billingStartsMs / 1000),
    daysLeft: Math.ceil(remaining / (24 * 60 * 60 * 1000)),
  };
}

/** Map a billing plan state onto the trial-history event it should record. */
export function trialEventForPlanState(planState: string): TrialEvent | null {
  switch (planState) {
    case "trialing":
      return "stripe_trial_started";
    case "active":
      return "converted_paid";
    case "past_due":
      return "past_due";
    case "canceled":
      return "canceled";
    case "lifetime":
      return "lifetime";
    default:
      return null;
  }
}

/**
 * Only record an event when the plan state actually changed — webhooks replay
 * and Stripe resends the same status many times per subscription.
 */
export function shouldRecordTrialEvent(
  previousPlanState: string | null | undefined,
  nextPlanState: string,
): boolean {
  if (trialEventForPlanState(nextPlanState) === null) return false;
  return previousPlanState !== nextPlanState;
}
