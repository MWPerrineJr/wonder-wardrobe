/** Prices a ticket from the server's own records. Every way to pay uses it, so none disagrees. */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { CheckoutLine, TicketInput } from "@/lib/checkout.schemas";
import {
  loadCheckoutBooking,
  loadSaleSettings,
  loadTeamAndServices,
  type CheckoutBooking,
} from "@/lib/checkout.server";
import { saleTotals, type TicketLine } from "@/lib/sale-totals";

type Client = SupabaseClient<Database>;
type Service = { id: string; name: string; price_cents: number };

/** The sale and its items, as `record_sale` saves them. */
export async function priceTicket(
  supabase: Client,
  ticket: TicketInput & { tipCents: number; paidInCash: boolean },
) {
  const { shopId, bookingId, discountCents, tipCents, tipProviderId, paidInCash } = ticket;
  const [settings, team, booking] = await Promise.all([
    loadSaleSettings(supabase, shopId),
    loadTeamAndServices(supabase, shopId),
    bookingId ? loadCheckoutBooking(supabase, shopId, bookingId) : null,
  ]);

  const lines = pricedLines(ticket.lines, team.services, booking);
  const depositCents = booking?.depositCents ?? 0;
  const totals = saleTotals({ lines, discountCents, tipCents, depositCents, paidInCash }, settings);
  if (totals.dueCents < 0) {
    throw new Error("The online deposit is more than the total. Lower the discount.");
  }
  if (totals.dueCents !== ticket.expectedDueCents) {
    throw new Error("A price or setting just changed. Check the new total and try again.");
  }

  const providerNames = new Map(team.providers.map((p) => [p.id, p.display_name]));
  const providerName = (id: string | null) => {
    if (id === null) return null;
    const name = providerNames.get(id);
    if (!name) throw new Error("Selected provider does not belong to this shop");
    return name;
  };
  const sale = {
    subtotal_cents: totals.subtotalCents,
    discount_cents: totals.discountCents,
    cash_discount_cents: totals.cashDiscountCents,
    tax_cents: totals.taxCents,
    tax_rate_thousandths: settings.taxRateThousandths,
    tip_cents: totals.tipCents,
    tip_provider_id: tipProviderId,
    tip_provider_name: providerName(tipProviderId),
    total_cents: totals.totalCents,
    deposit_cents: totals.depositCents,
    due_cents: totals.dueCents,
  };
  const items = lines.map((line, i) => ({
    kind: line.kind,
    name: line.name,
    provider_id: ticket.lines[i].providerId,
    provider_name: providerName(ticket.lines[i].providerId),
    unit_price_cents: line.unitPriceCents,
    quantity: line.quantity,
    discount_cents: totals.lines[i].discountCents,
    tax_cents: totals.lines[i].taxCents,
    total_cents: totals.lines[i].totalCents,
  }));
  return { sale, items };
}

/** The booked service keeps the price the client booked at, even if the menu changed. */
function pricedLines(
  lines: readonly CheckoutLine[],
  services: readonly Service[],
  booking: CheckoutBooking | null,
): (TicketLine & { name: string })[] {
  if (lines.filter((line) => line.type === "booked").length > 1) {
    throw new Error("The booked service can only be on the ticket once.");
  }
  return lines.map((line) => {
    if (line.type === "product") {
      const { name, unitPriceCents, quantity } = line;
      return { kind: "product", name, unitPriceCents, quantity };
    }
    if (line.type === "booked") {
      if (!booking) throw new Error("Appointment not found");
      const { serviceName: name, priceCents: unitPriceCents } = booking;
      return { kind: "service", name, unitPriceCents, quantity: 1 };
    }
    const service = services.find((s) => s.id === line.serviceId);
    if (!service) throw new Error("That service isn't on your menu any more.");
    return {
      kind: "service",
      name: service.name,
      unitPriceCents: service.price_cents,
      quantity: line.quantity,
    };
  });
}
