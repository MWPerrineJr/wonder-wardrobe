import { useState } from "react";

import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/lib/expense-categories";
import { parseMoney } from "@/lib/money-input";

/** What an expense and a repeating expense have in common, as typed. */
export type TypedExpense = { amount: string; category: ExpenseCategory | ""; supplier: string };
type Saved = { amount_cents: number; category: string; supplier: string | null };

export const isCategory = (value: string): value is ExpenseCategory =>
  EXPENSE_CATEGORIES.some((category) => category === value);

const EMPTY: TypedExpense = { amount: "", category: "", supplier: "" };

/** Holds the shared fields. `details` is null until they can be saved. */
export function useExpenseFields(saved?: Saved) {
  const [typed, setTyped] = useState<TypedExpense>(() =>
    saved
      ? {
          amount: (saved.amount_cents / 100).toFixed(2),
          category: isCategory(saved.category) ? saved.category : "",
          supplier: saved.supplier ?? "",
        }
      : EMPTY,
  );
  const amountCents = parseMoney(typed.amount);
  const details =
    amountCents && typed.category
      ? { amountCents, category: typed.category, supplier: typed.supplier }
      : null;
  return { typed, setTyped, details, clear: () => setTyped(EMPTY) };
}

export type ExpenseFieldsState = ReturnType<typeof useExpenseFields>;
