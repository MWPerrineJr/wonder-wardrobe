import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExpenseForm } from "@/components/expense-form";
import { RepeatingExpenses } from "@/components/repeating-expenses";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatShopTime } from "@/lib/booking-time";
import { formatMoney } from "@/lib/cancellation";
import { CATEGORY_NAMES, type ExpenseCategory } from "@/lib/expense-categories";
import { deleteExpense, getExpenses, type MonthExpenses } from "@/lib/expenses.functions";
import { addMonths, monthName, monthOf } from "@/lib/months";

type Expense = MonthExpenses["expenses"][number];

const cardClass =
  "bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm";
const buttonClass =
  "bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md disabled:opacity-50";

/** What the shop spent, a month at a time (R33). */
export function Expenses({ shopId }: { shopId: string }) {
  const qc = useQueryClient();
  // Undefined is this month at the shop, which only the server knows for sure.
  const [chosenMonth, setChosenMonth] = useState<string | undefined>();
  const query = useQuery({
    queryKey: ["expenses", shopId, chosenMonth ?? "this-month"],
    queryFn: () => getExpenses({ data: { shopId, month: chosenMonth } }),
    // Keeps the form, and what's typed in it, while another month loads.
    placeholderData: keepPreviousData,
  });

  if (query.isPending) return <p className="text-on-surface-variant">Loading expenses…</p>;
  if (query.isError) return <p className="text-error">{query.error.message}</p>;
  const { today, month, expenses, repeating } = query.data;
  const thisMonth = monthOf(today);
  const go = (next: string) => setChosenMonth(next >= thisMonth ? undefined : next);
  const reload = () => qc.invalidateQueries({ queryKey: ["expenses", shopId] });
  const showSaved = (date: string) => {
    go(monthOf(date));
    void reload();
  };

  return (
    <>
      <section className={cardClass}>
        <h2 className="font-headline-md text-headline-md text-on-surface">Add an expense</h2>
        <ExpenseForm shopId={shopId} today={today} onSaved={showSaved} />
      </section>
      <section className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => go(addMonths(month, -1))}
            className={buttonClass}
          >
            ‹
          </button>
          <h2 className="font-headline-md text-headline-md text-on-surface text-center">
            {monthName(month)}
          </h2>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= thisMonth}
            onClick={() => go(addMonths(month, 1))}
            className={buttonClass}
          >
            ›
          </button>
        </div>
        <MonthList shopId={shopId} today={today} expenses={expenses} onChanged={reload} />
      </section>
      <RepeatingExpenses shopId={shopId} today={today} repeating={repeating} onChanged={reload} />
    </>
  );
}

function MonthList({
  shopId,
  today,
  expenses,
  onChanged,
}: {
  shopId: string;
  today: string;
  expenses: Expense[];
  onChanged: () => void;
}) {
  const [toEdit, setToEdit] = useState<Expense | null>(null);
  const [toDelete, setToDelete] = useState<Expense | null>(null);
  if (expenses.length === 0) {
    return <p className="text-on-surface-variant">No expenses in this month.</p>;
  }
  const totalCents = expenses.reduce((sum, expense) => sum + expense.amount_cents, 0);

  return (
    <>
      <div className="flex justify-between gap-4 font-bold text-on-surface">
        <span>Total spent</span>
        <span data-testid="expenses-total">{formatMoney(totalCents)}</span>
      </div>
      <ul className="flex flex-col gap-3">
        {expenses.map((expense) => (
          <li
            key={expense.id}
            className="border border-border-subtle rounded-lg p-4 flex flex-col gap-2"
          >
            <div className="flex justify-between gap-4 text-on-surface">
              <span className="min-w-0 break-words">
                {CATEGORY_NAMES[expense.category as ExpenseCategory]}
                {expense.supplier && `: ${expense.supplier}`}
              </span>
              <span className="font-bold">{formatMoney(expense.amount_cents)}</span>
            </div>
            <p className="text-label-sm text-text-muted break-words">
              {dayName(expense.expense_date)}
              {expense.note && ` • ${expense.note}`}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setToEdit(expense)} className={buttonClass}>
                Edit
              </button>
              <button type="button" onClick={() => setToDelete(expense)} className={buttonClass}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
      {toEdit && (
        <Dialog open onOpenChange={(open) => !open && setToEdit(null)}>
          <DialogContent>
            <DialogTitle>Edit expense</DialogTitle>
            <DialogDescription>Changes only this one.</DialogDescription>
            <ExpenseForm
              shopId={shopId}
              today={today}
              expense={toEdit}
              onSaved={() => {
                setToEdit(null);
                onChanged();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
      {toDelete && (
        <ConfirmDialog
          title="Delete this expense?"
          description={`${formatMoney(toDelete.amount_cents)} on ${dayName(toDelete.expense_date)} is removed from your records for good.`}
          keepLabel="Keep expense"
          confirmLabel="Delete expense"
          doneMessage="Expense deleted."
          action={() => deleteExpense({ data: { shopId, expenseId: toDelete.id } })}
          onDone={onChanged}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );
}

/** A calendar date has no time zone, so it's read and shown as UTC. */
const dayName = (date: string) =>
  formatShopTime(`${date}T00:00:00Z`, "UTC", { month: "short", day: "numeric", year: "numeric" });
