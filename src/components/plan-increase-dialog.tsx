import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getBillingStatus, type BillingStatus } from "@/lib/billing.functions";
import type { BillingCycle } from "@/lib/legal";
import { hasCurrentPlan } from "@/lib/plan-summary";
import { barbersLabel, billedBarbers, cycleForPriceId, planPriceLabel } from "@/lib/pricing";
import { getStripeEnvironment } from "@/lib/stripe";

type Increase = {
  name: string;
  from: number;
  to: number;
  cycle: BillingCycle;
  onTrial: boolean;
  onAgree: (agreedBarbers: number) => void;
};

function whenCharged({ cycle, onTrial }: Increase): string {
  if (onTrial) return "Nothing is charged until your free trial ends.";
  if (cycle === "yearly") return "Your card is charged now for the rest of this year.";
  return "You'll pay for the days left in this month on your next bill.";
}

/** The cycle of a plan whose bill follows the team, or null when there is nothing to pay. */
const paidCycle = (status: BillingStatus): BillingCycle | null =>
  status.lifetime || !hasCurrentPlan(status.status) ? null : cycleForPriceId(status.priceId);

/**
 * Shows the new total before someone who raises the shop's bill joins the team. `ask` goes
 * straight ahead when the bill stays the same. The server checks the agreed number again.
 */
export function usePlanIncrease(shopId: string, takingBookings: number) {
  const queryClient = useQueryClient();
  const [increase, setIncrease] = useState<Increase | null>(null);

  async function ask(name: string, onAgree: (agreedBarbers?: number) => void) {
    const from = billedBarbers(takingBookings);
    const to = billedBarbers(takingBookings + 1);
    if (to === from) return onAgree();
    try {
      const status = await queryClient.fetchQuery({
        queryKey: ["owner", "billing", shopId],
        queryFn: () => getBillingStatus({ data: { shopId, environment: getStripeEnvironment() } }),
      });
      const cycle = paidCycle(status);
      if (!cycle) return onAgree();
      setIncrease({ name, from, to, cycle, onTrial: status.status === "trialing", onAgree });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your plan couldn't be checked.");
    }
  }

  const dialog = (
    <AlertDialog open={increase !== null} onOpenChange={(open) => !open && setIncrease(null)}>
      {increase && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Add {increase.name} to your plan?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="flex flex-col gap-2 text-left">
                <span>
                  Your plan goes from {barbersLabel(increase.from)} to {barbersLabel(increase.to)}:{" "}
                  {planPriceLabel(increase.cycle, increase.to)} instead of{" "}
                  {planPriceLabel(increase.cycle, increase.from)}, before tax.
                </span>
                <span>{whenCharged(increase)}</span>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction onClick={() => increase.onAgree(increase.to)}>
              Add to plan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
  return { ask, dialog };
}
