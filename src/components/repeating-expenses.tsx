import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExpenseFields, Field, inputClass } from "@/components/expense-fields";
import { useExpenseFields } from "@/hooks/use-expense-fields";
import { useShopData } from "@/hooks/use-shop-data";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/cancellation";
import { CATEGORY_NAMES, type ExpenseCategory } from "@/lib/expense-categories";
import type { MonthExpenses } from "@/lib/expenses.functions";
import { monthName, monthOf } from "@/lib/months";

type Repeating = MonthExpenses["repeating"][number];

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function RepeatingExpenses({
  shopId,
  today,
  repeating,
  onChanged,
}: {
  shopId: string;
  today: string;
  repeating: Repeating[];
  onChanged: () => void;
}) {
  const shopData = useShopData();
  const [toChange, setToChange] = useState<Repeating | null>(null);
  const [toStop, setToStop] = useState<Repeating | null>(null);
  if (repeating.length === 0) return null;

  return (
    <section
      aria-labelledby="repeating-expenses"
      className="bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm"
    >
      <h2 id="repeating-expenses" className="font-headline-md text-headline-md text-on-surface">
        Repeating expenses
      </h2>
      <ul className="flex flex-col gap-3">
        {repeating.map((item) => (
          <li
            key={item.id}
            className="border border-border-subtle rounded-lg p-4 flex flex-col gap-2"
          >
            <div className="flex justify-between gap-4 text-on-surface">
              <span className="min-w-0 break-words">
                {CATEGORY_NAMES[item.category as ExpenseCategory]}
                {item.supplier && `: ${item.supplier}`}
              </span>
              <span className="font-bold">{formatMoney(item.amount_cents)}</span>
            </div>
            <p className="text-label-sm text-text-muted">
              Day {item.day_of_month} of each month
              {item.start_month > today && `, from ${monthName(monthOf(item.start_month))}`}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setToChange(item)} className={buttonClass}>
                Change
              </button>
              <button type="button" onClick={() => setToStop(item)} className={buttonClass}>
                Stop
              </button>
            </div>
          </li>
        ))}
      </ul>
      {toChange && (
        <ChangeDialog
          shopId={shopId}
          item={toChange}
          onClose={() => setToChange(null)}
          onChanged={onChanged}
        />
      )}
      {toStop && (
        <ConfirmDialog
          title="Stop this repeating expense?"
          description="It won't be added again. The ones already added stay in your records."
          keepLabel="Keep repeating"
          confirmLabel="Stop repeating"
          doneMessage="Repeating expense stopped."
          action={() => shopData.stopRepeatingExpense({ data: { shopId, repeatingId: toStop.id } })}
          onDone={onChanged}
          onClose={() => setToStop(null)}
        />
      )}
    </section>
  );
}

const buttonClass =
  "bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md";

function ChangeDialog({
  shopId,
  item,
  onClose,
  onChanged,
}: {
  shopId: string;
  item: Repeating;
  onClose: () => void;
  onChanged: () => void;
}) {
  const shopData = useShopData();
  const fields = useExpenseFields(item);
  const { details } = fields;
  const [dayOfMonth, setDayOfMonth] = useState(item.day_of_month);
  const save = useMutation({
    mutationFn: async () => {
      if (!details) return;
      await shopData.changeRepeatingExpense({
        data: { shopId, repeatingId: item.id, ...details, dayOfMonth },
      });
    },
    onSuccess: () => {
      toast.success("Repeating expense changed.");
      onChanged();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Change repeating expense</DialogTitle>
        <DialogDescription>
          This applies from the next time it's added. The ones already added stay as they are.
        </DialogDescription>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <ExpenseFields fields={fields}>
            <Field label="Day of the month">
              <select
                value={dayOfMonth}
                onChange={(e) => setDayOfMonth(Number(e.target.value))}
                className={inputClass}
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </Field>
          </ExpenseFields>
          {dayOfMonth > 28 && (
            <p className="text-label-md text-on-surface-variant">
              In a shorter month, it's added on the last day.
            </p>
          )}
          <button
            type="submit"
            disabled={!details || save.isPending}
            className="self-start bg-primary text-on-primary rounded-lg px-4 py-2 font-label-md font-bold disabled:opacity-50"
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
