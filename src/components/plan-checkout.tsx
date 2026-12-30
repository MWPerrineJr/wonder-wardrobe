import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useId, useMemo, useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { createCheckoutSession } from "@/lib/billing.functions";
import { POLICIES_LAST_UPDATED, renewalDisclosure, type BillingCycle } from "@/lib/legal";
import {
  PLAN_TIERS,
  getStripeEnvironment,
  tierForPriceId,
  type AnalyticsPriceId,
} from "@/lib/stripe";
import { getStripe } from "@/lib/stripe-loader";

/** The renewal terms, then the card form once the owner has agreed to them. */
export function PlanCheckout({
  shopId,
  priceId,
  trialDaysLeft,
}: {
  shopId: string;
  priceId: AnalyticsPriceId;
  trialDaysLeft: number;
}) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="bg-surface border border-border-subtle rounded-xl p-4 shadow-sm">
      <CheckoutTerms priceId={priceId} trialDaysLeft={trialDaysLeft} />
      <TermsAgreement agreed={agreed} onChange={setAgreed} />
      {agreed ? (
        <CheckoutForm shopId={shopId} priceId={priceId} />
      ) : (
        <p className="text-body-md text-on-surface-variant">Tick the box to continue to payment.</p>
      )}
    </div>
  );
}

/** Auto-renewal terms shown before payment, as state auto-renewal laws require. */
function CheckoutTerms({
  priceId,
  trialDaysLeft,
}: {
  priceId: AnalyticsPriceId;
  trialDaysLeft: number;
}) {
  const tier = PLAN_TIERS.find((t) => t.id === tierForPriceId(priceId));
  if (!tier) return null;
  // Derived from the chosen price, not the toggle, which can change after a plan is picked.
  const cycle: BillingCycle = priceId === tier.yearlyPriceId ? "yearly" : "monthly";
  const priceLabel = cycle === "yearly" ? tier.yearlyLabel : tier.monthlyLabel;
  return (
    <div className="mb-4 rounded-lg border border-border-subtle bg-surface-container p-4 text-body-md text-on-surface">
      <p className="font-bold mb-1">Auto-renew is on for this plan</p>
      <p className="text-on-surface-variant">
        {renewalDisclosure({ cycle, priceLabel, trialDaysLeft })}
      </p>
      <p className="text-on-surface-variant mt-2">
        You can turn off auto-renew in Billing any time after you subscribe.
      </p>
    </div>
  );
}

/** Starts unticked: agreeing has to be the owner's own action. The server checks it too. */
function TermsAgreement({
  agreed,
  onChange,
}: {
  agreed: boolean;
  onChange: (agreed: boolean) => void;
}) {
  const boxId = useId();
  // The policies open in a new tab, so reading them doesn't lose the checkout.
  return (
    <div className="mb-4 flex items-start gap-3">
      <Checkbox
        id={boxId}
        checked={agreed}
        onCheckedChange={(checked) => onChange(checked === true)}
        className="mt-1"
      />
      <label htmlFor={boxId} className="text-body-md text-on-surface cursor-pointer">
        I agree to the{" "}
        <Link to="/terms" target="_blank" className="text-primary underline">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link to="/cancellation" target="_blank" className="text-primary underline">
          Cancellation Policy
        </Link>
        , and I understand my plan renews automatically until I turn off auto-renew.
      </label>
    </div>
  );
}

function CheckoutForm({ shopId, priceId }: { shopId: string; priceId: AnalyticsPriceId }) {
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);

  const startCheckout = useCallback(async () => {
    const result = await createCheckoutSession({
      data: {
        shopId,
        environment: getStripeEnvironment(),
        priceId,
        agreedTermsVersion: POLICIES_LAST_UPDATED,
        returnUrl: `/owner/subscribe?shop=${shopId}&billing=complete`,
      },
    });
    if ("alreadyPaid" in result) {
      await navigate({
        to: "/owner/subscribe",
        search: { shop: shopId, billing: "already-paid" },
        replace: true,
      });
      throw new Error("This shop already has a plan.");
    }
    if ("error" in result) throw new Error(result.error);
    if (!result.clientSecret) throw new Error("Checkout could not be started.");
    return result.clientSecret;
  }, [navigate, shopId, priceId]);

  // Stripe's form stays blank when this fails, so the page has to say why.
  const fetchClientSecret = useCallback(async () => {
    try {
      return await startCheckout();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Checkout could not be started.");
      throw error;
    }
  }, [startCheckout]);

  const options = useMemo(() => ({ fetchClientSecret }), [fetchClientSecret]);

  if (failure) {
    return (
      <div role="alert" className="text-body-md text-on-surface">
        <p className="font-bold">Payment couldn't be started, so you haven't been charged.</p>
        <p className="text-on-surface-variant">{failure}</p>
      </div>
    );
  }

  return (
    <div id="checkout" key={priceId}>
      <EmbeddedCheckoutProvider stripe={getStripe()} options={options}>
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
