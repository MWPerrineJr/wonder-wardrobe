import { z } from "zod";

import { PAYMENT_METHODS } from "./sale-totals.ts";

const MAX_CENTS = 1_000_000;
const MAX_QUANTITY = 99;

const cents = z.number().int().nonnegative().max(MAX_CENTS);
const quantity = z.number().int().positive().max(MAX_QUANTITY);
const providerId = z.string().uuid().nullable();
export const paymentMethodSchema = z.enum(PAYMENT_METHODS);

/** Services carry no price: the server reads it. Only a product's is typed by the owner. */
const checkoutLineSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("booked"), providerId }),
  z.object({ type: z.literal("service"), serviceId: z.string().uuid(), quantity, providerId }),
  z.object({
    type: z.literal("product"),
    name: z.string().trim().min(1, "Enter the product's name").max(120),
    unitPriceCents: cents,
    quantity,
    providerId,
  }),
]);

export const TicketInput = z.object({
  shopId: z.string().uuid(),
  bookingId: z.string().uuid().nullable(),
  /** Made once per ticket, so sending it again can't make a second sale. */
  requestId: z.string().uuid(),
  lines: z.array(checkoutLineSchema).min(1, "Add a service or product").max(50),
  discountCents: cents,
  tipProviderId: providerId,
  /** What the owner was shown. A different answer here saves nothing. */
  expectedDueCents: z.number().int(),
});

export type TicketInput = z.infer<typeof TicketInput>;

export const CompleteSaleInput = TicketInput.extend({
  tipCents: cents,
  payments: z
    .array(z.object({ method: paymentMethodSchema, amountCents: cents.positive() }))
    .max(PAYMENT_METHODS.length),
});

export type CheckoutLine = z.infer<typeof checkoutLineSchema>;

export const VoidSaleInput = z.object({
  shopId: z.string().uuid(),
  saleId: z.string().uuid(),
  requestId: z.string().uuid(),
});

export const RefundSaleInput = VoidSaleInput.extend({
  itemIds: z.array(z.string().uuid()).max(50),
  tipCents: cents,
  method: paymentMethodSchema,
});

/** Back to the card it was paid with by phone. */
export const RefundPhoneSaleInput = RefundSaleInput.omit({ method: true });

const shopDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const DaySalesInput = z.object({
  shopId: z.string().uuid(),
  /** Left out: today at the shop. */
  date: shopDate.optional(),
});

export const CloseDayInput = z.object({
  shopId: z.string().uuid(),
  date: shopDate,
  countedCashCents: z.number().int().nonnegative().max(100_000_000),
  note: z.string().trim().max(500),
});
