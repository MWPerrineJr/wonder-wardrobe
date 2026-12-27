import { z } from "zod";

import { EXPENSE_CATEGORIES } from "./expense-categories.ts";

/** $1,000,000: well above any one expense, and a guard against a slipped finger. */
const MAX_CENTS = 100_000_000;

const id = z.string().uuid();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((text) => text || null);

/** This century only: a repeating expense is added for every month since its start. */
const date = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/)
  .refine((text) => {
    const parsed = new Date(`${text}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text);
  }, "That date doesn't exist");

const details = z.object({
  shopId: id,
  amountCents: z.number().int().positive().max(MAX_CENTS),
  category: z.enum(EXPENSE_CATEGORIES),
  supplier: optionalText(120),
});

export const ExpensesInput = z.object({
  shopId: id,
  /** Left out: this month at the shop. */
  month: z
    .string()
    .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
    .optional(),
});

export const AddExpenseInput = details.extend({ date, note: optionalText(500) });
export const ChangeExpenseInput = AddExpenseInput.extend({ expenseId: id });
export const DeleteExpenseInput = z.object({ shopId: id, expenseId: id });

/** Repeats on the start date's day of the month. */
export const AddRepeatingExpenseInput = details.extend({ startDate: date });
export const ChangeRepeatingExpenseInput = details.extend({
  repeatingId: id,
  dayOfMonth: z.number().int().min(1).max(31),
});
export const StopRepeatingExpenseInput = z.object({ shopId: id, repeatingId: id });
