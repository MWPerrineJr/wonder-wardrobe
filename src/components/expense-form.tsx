import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ExpenseFields, Field, inputClass } from "@/components/expense-fields";
import { useExpenseFields } from "@/hooks/use-expense-fields";
import { useShopData } from "@/hooks/use-shop-data";
import type { MonthExpenses } from "@/lib/expenses.functions";

/** Adds an expense, once or every month, or changes a saved one. */
export function ExpenseForm({
  shopId,
  today,
  expense,
  onSaved,
}: {
  shopId: string;
  today: string;
  expense?: MonthExpenses["expenses"][number];
  onSaved: (date: string) => void;
}) {
  const shopData = useShopData();
  const fields = useExpenseFields(expense);
  const [date, setDate] = useState(expense?.expense_date ?? today);
  const [note, setNote] = useState(expense?.note ?? "");
  const [repeats, setRepeats] = useState(false);
  const { details } = fields;
  // A repeating expense can start later; one that was paid can't.
  const notYet = !repeats && date > today;

  const save = useMutation({
    mutationFn: async () => {
      if (!details) return;
      if (expense) {
        await shopData.changeExpense({
          data: { shopId, expenseId: expense.id, ...details, date, note },
        });
      } else if (repeats) {
        await shopData.addRepeatingExpense({ data: { shopId, ...details, startDate: date } });
      } else {
        await shopData.addExpense({ data: { shopId, ...details, date, note } });
      }
    },
    onSuccess: () => {
      toast.success(repeats ? "Repeating expense saved." : "Expense saved.");
      fields.clear();
      setNote("");
      setRepeats(false);
      setDate(today);
      onSaved(date);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <ExpenseFields fields={fields}>
        <Field label="Date">
          <input
            type="date"
            required
            value={date}
            min="2000-01-01"
            max={repeats ? undefined : today}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
          />
        </Field>
      </ExpenseFields>
      {!repeats && (
        <Field label="Note (optional)">
          <input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
        </Field>
      )}
      {!expense && (
        <label className="flex items-center gap-3 text-on-surface">
          <input type="checkbox" checked={repeats} onChange={(e) => setRepeats(e.target.checked)} />
          Repeats every month
        </label>
      )}
      {repeats && date && (
        <p className="text-label-md text-on-surface-variant">
          Added on day {Number(date.slice(8))} of each month, starting with this date.
        </p>
      )}
      {notYet && <p className="text-error text-label-md">That day hasn't happened yet.</p>}
      <button
        type="submit"
        disabled={!details || !date || notYet || save.isPending}
        className="self-start bg-primary text-on-primary rounded-lg px-4 py-2 font-label-md font-bold disabled:opacity-50"
      >
        {save.isPending ? "Saving…" : expense ? "Save changes" : "Add expense"}
      </button>
    </form>
  );
}
