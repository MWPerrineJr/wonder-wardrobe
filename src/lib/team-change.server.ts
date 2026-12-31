import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { dbError } from "@/lib/db-error";
import { requireShopKind } from "@/lib/payments-request.server";
import { runningPlan } from "@/lib/plan-barbers.server";
import { barbersLabel, billedBarbers, planPriceLabel } from "@/lib/pricing";

/**
 * Refuses a team change that raises the shop's bill unless the owner agreed to that number of
 * barbers, so nobody pays more without seeing the new total. `before` and `after` count the
 * people taking bookings.
 */
export async function requireAgreedBill(
  supabase: SupabaseClient<Database>,
  shopId: string,
  { before, after, agreedBarbers }: { before: number; after: number; agreedBarbers?: number },
): Promise<void> {
  const barbers = billedBarbers(after);
  if (barbers === billedBarbers(before)) return;
  const plan = await runningPlan(supabase, shopId).catch((error: unknown) => {
    throw dbError(error, "billing");
  });
  if (!plan) return;
  // Changing the bill is a payment action, so the preview can't do it for a real shop (R28).
  await requireShopKind(shopId);
  if (barbers < billedBarbers(before) || agreedBarbers === barbers) return;
  throw new Error(
    `This makes your plan ${barbersLabel(barbers)} at ${planPriceLabel(plan.cycle, barbers)}. ` +
      `Refresh the page to agree to the new total.`,
  );
}
