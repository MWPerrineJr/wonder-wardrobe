/** How a shop's own plan is described on Billing and the Payments tab. */

export const CURRENT_STATUSES = ["trialing", "active", "past_due"];

const STATUS_COPY: Record<string, string> = {
  trialing: "Free trial",
  active: "Active",
  past_due: "Payment failed — retrying",
};

/** Whether the shop has a plan that is running, or whose payment is being retried. */
export function hasCurrentPlan(status: string | null | undefined): boolean {
  return CURRENT_STATUSES.includes(status ?? "");
}

/** Whether a shop that predates paid-only is still in its free notice window. */
export function inFreeWindow(
  plan: { lifetime: boolean; status: string | null; freeUntil: string | null },
  now: Date = new Date(),
): boolean {
  if (plan.lifetime || !plan.freeUntil || hasCurrentPlan(plan.status)) return false;
  return new Date(plan.freeUntil).getTime() > now.getTime();
}

type PlanFacts = {
  lifetime: boolean;
  status: string | null;
  cancelAtPeriodEnd: boolean;
  /** Dates as the owner reads them. freeUntil is null once the window has ended. */
  endsOn: string | null;
  freeUntil: string | null;
  priceLabel: string | null;
};

export function planSummary(plan: PlanFacts): { status: string; detail: string } {
  if (plan.lifetime) {
    return { status: "Lifetime access", detail: "Nothing to pay and no renewal date" };
  }
  if (plan.status && hasCurrentPlan(plan.status)) {
    return { status: STATUS_COPY[plan.status] ?? plan.status, detail: renewalLine(plan) };
  }
  if (plan.freeUntil) {
    return {
      status: `Free until ${plan.freeUntil}`,
      detail: "Choose a plan to keep your shop live after that",
    };
  }
  return { status: "No plan", detail: "Choose a plan to keep your shop live" };
}

/** When the next charge happens, or when access ends. */
function renewalLine(plan: PlanFacts): string {
  const { status, cancelAtPeriodEnd, endsOn, priceLabel } = plan;
  if (!endsOn) return "";
  if (cancelAtPeriodEnd) return `Ends on ${endsOn}, no further charges`;
  const price = priceLabel ? ` at ${priceLabel}` : "";
  return status === "trialing"
    ? `Trial ends ${endsOn}, then renews${price}`
    : `Renews ${endsOn}${price}`;
}
