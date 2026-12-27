import type { ReactNode } from "react";

import { AmountInput } from "@/components/checkout-dialog";
import { isCategory, type ExpenseFieldsState, type TypedExpense } from "@/hooks/use-expense-fields";
import { CATEGORY_NAMES, EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { parseMoney } from "@/lib/money-input";

export const inputClass =
  "bg-surface-container border border-border-subtle rounded px-3 py-2 text-on-surface w-full";

export function ExpenseFields({
  fields: { typed, setTyped },
  children,
}: {
  fields: ExpenseFieldsState;
  children?: ReactNode;
}) {
  const set = (change: Partial<TypedExpense>) => setTyped((before) => ({ ...before, ...change }));
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <AmountInput
          label="Amount ($)"
          value={typed.amount}
          onChange={(amount) => set({ amount })}
        />
        <Field label="Category">
          <select
            value={typed.category}
            onChange={(e) => isCategory(e.target.value) && set({ category: e.target.value })}
            className={inputClass}
          >
            <option value="" disabled>
              Choose one
            </option>
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_NAMES[category]}
              </option>
            ))}
          </select>
        </Field>
        {children}
        <Field label="Paid to (optional)">
          <input
            value={typed.supplier}
            maxLength={120}
            onChange={(e) => set({ supplier: e.target.value })}
            className={inputClass}
          />
        </Field>
      </div>
      {parseMoney(typed.amount) === null && (
        <p className="text-error text-label-md">Enter amounts like 12.50</p>
      )}
    </>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 min-w-0">
      <span className="font-label-sm text-label-sm text-on-surface-variant">{label}</span>
      {children}
    </label>
  );
}
