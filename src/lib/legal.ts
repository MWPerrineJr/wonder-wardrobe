/**
 * Facts the Terms, Privacy Policy and Cancellation Policy share, kept in one
 * place so the three pages and the checkout notice cannot disagree.
 */
import { SUPPORT_EMAIL } from "./support.ts";

export const LEGAL_ENTITY = "Pandagentic";
export const PRODUCT_NAME = "The Standing Chair";
export const GOVERNING_STATE = "Texas";
export const LEGAL_EMAIL = SUPPORT_EMAIL;

// Interim address until a registered agent or virtual mailbox is set up; it is
// shown publicly on all three policy pages.
export const LEGAL_MAILING_ADDRESS: string | null = "1023 Cerro Alto Dr, San Antonio, TX 78213";

// Update whenever any of the three documents changes in substance.
export const POLICIES_LAST_UPDATED = "December 31, 2026";

// Days a shop stays offline after its paid term ends before its data is deleted.
export const SHOP_DELETION_GRACE_DAYS = 30;

// Days of notice before an account is suspended or closed for reasons other than a breach.
export const NOTICE_OF_CHANGES_DAYS = 30;

// Window for opting out of arbitration after first accepting the Terms.
export const ARBITRATION_OPT_OUT_DAYS = 30;

export type BillingCycle = "monthly" | "yearly";

/** The renewal terms shown next to checkout; must match the Cancellation Policy. */
export function renewalDisclosure(input: {
  cycle: BillingCycle;
  priceLabel: string;
  trialDaysLeft: number;
}): string {
  const term = input.cycle === "monthly" ? "month" : "year";
  const days = input.trialDaysLeft;
  const trial =
    days > 0
      ? `You won't be charged during your free trial (${days} ${days === 1 ? "day" : "days"} left). After that, your`
      : "Your";
  return (
    `${trial} plan renews automatically every ${term} at ${input.priceLabel} until you turn ` +
    `off auto-renew in Billing. The total follows the number of barbers taking bookings. ` +
    `Payments are non-refundable. When you turn off auto-renew you ` +
    `won't be charged again, and your shop stays live until the end of the ${term} you paid ` +
    `for. Then it goes offline, and its data is deleted ${SHOP_DELETION_GRACE_DAYS} days later.`
  );
}
