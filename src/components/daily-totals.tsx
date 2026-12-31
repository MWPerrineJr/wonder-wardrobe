import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AmountInput, CheckoutDialog } from "@/components/checkout-dialog";
import { SalesDownload } from "@/components/sales-download";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useShopData } from "@/hooks/use-shop-data";
import { addDays, formatShopTime } from "@/lib/booking-time";
import type { DaySales } from "@/lib/daily-totals.functions";
import { formatMoney } from "@/lib/money";
import { parseMoney } from "@/lib/money-input";
import { PAYMENT_APPS } from "@/lib/payment-links";
import { METHOD_NAMES, signedMoney } from "@/lib/sale-labels";
import { PAYMENT_METHODS, type SaleMethod } from "@/lib/sale-totals";

type Entry = DaySales["entries"][number];

const cardClass =
  "bg-surface border border-border-subtle rounded-xl p-6 flex flex-col gap-4 shadow-sm";
const buttonClass =
  "bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md disabled:opacity-50";
const primaryClass =
  "bg-primary text-on-primary rounded-lg px-4 py-2 font-label-md font-bold disabled:opacity-50";

export function DailyTotals({ shopId, firstDate }: { shopId: string; firstDate?: string }) {
  const shopData = useShopData();
  // Undefined is today at the shop, which only the server knows for sure.
  const [chosenDate, setChosenDate] = useState(firstDate);
  const [selling, setSelling] = useState(false);
  const day = useQuery({
    queryKey: ["day-sales", shopId, chosenDate ?? "today"],
    queryFn: () => shopData.getDaySales({ data: { shopId, date: chosenDate } }),
  });

  if (day.isPending) return <p className="text-on-surface-variant">Loading sales…</p>;
  if (day.isError) return <p className="text-error">{day.error.message}</p>;
  const { date, today } = day.data;
  const go = (next: string) => setChosenDate(next === today ? undefined : next);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label="Previous day"
          onClick={() => go(addDays(date, -1))}
          className={buttonClass}
        >
          ‹
        </button>
        <input
          type="date"
          aria-label="Day"
          value={date}
          max={today}
          onChange={(e) => e.target.value && e.target.value <= today && go(e.target.value)}
          className="bg-surface border border-border-subtle rounded-lg px-3 py-2 text-on-surface"
        />
        <button
          type="button"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => go(addDays(date, 1))}
          className={buttonClass}
        >
          ›
        </button>
        <button type="button" onClick={() => setSelling(true)} className={primaryClass}>
          New sale
        </button>
        <SalesDownload shopId={shopId} />
      </div>
      <PhoneMoneyOwed shopId={shopId} owed={day.data.phoneOwed} />
      <TotalsCard totals={day.data.totals} />
      <EntriesCard shopId={shopId} day={day.data} />
      <CloseDayCard key={date} shopId={shopId} day={day.data} />
      {selling && (
        <CheckoutDialog shopId={shopId} bookingId={null} onClose={() => setSelling(false)} />
      )}
    </>
  );
}

/** On every day, so a refund Stripe refused yesterday isn't missed today. */
function PhoneMoneyOwed({ shopId, owed }: { shopId: string; owed: DaySales["phoneOwed"] }) {
  const qc = useQueryClient();
  const shopData = useShopData();
  const retry = useMutation({
    mutationFn: () => shopData.retryPhoneRefunds({ data: { shopId } }),
    onSuccess: ({ refundError }) => {
      if (refundError) toast.error(refundError);
      else toast.success("Sent back to the card.");
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["day-sales", shopId] }),
  });
  if (owed.count === 0) return null;
  return (
    <section role="alert" className={`${cardClass} border-error`}>
      <p className="text-on-surface">
        {owed.count === 1
          ? `A refund of ${formatMoney(owed.cents)} hasn't gone back to your client's card yet.`
          : `${owed.count} refunds, ${formatMoney(owed.cents)} in all, haven't gone back to your clients' cards yet.`}
      </p>
      <button
        type="button"
        onClick={() => retry.mutate()}
        disabled={retry.isPending}
        className={`${buttonClass} self-start`}
      >
        {retry.isPending ? "Trying…" : "Try again"}
      </button>
    </section>
  );
}

function TotalsCard({ totals }: { totals: DaySales["totals"] }) {
  const { byMethod } = totals;
  const details: [string, number][] = [
    ["Tips", totals.tipsCents],
    ["Tax", totals.taxCents],
    ["Refunds given", totals.refundsCents],
    ["Processing fees", totals.processingFeesCents],
    ["Late fees kept", totals.lateFeesKeptCents],
  ];
  return (
    <section className={cardClass}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-headline-md text-headline-md text-on-surface">Money received</h2>
        <span
          data-testid="received"
          data-figure
          className="font-headline-md text-headline-md text-primary font-bold"
        >
          {signedMoney(totals.receivedCents)}
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <AmountList
          rows={[
            ...(byMethod.phone === 0
              ? []
              : [[METHOD_NAMES.phone, byMethod.phone] as [string, number]]),
            [METHOD_NAMES.cash, byMethod.cash],
            [METHOD_NAMES.own_card, byMethod.own_card],
            ...PAYMENT_APPS.filter(({ app }) => byMethod[app] !== 0).map(
              ({ app, name }): [string, number] => [name, byMethod[app]],
            ),
            [METHOD_NAMES.other, byMethod.other],
            ["Paid online", byMethod.online],
          ]}
        />
        <AmountList rows={details} />
      </div>
      <p className="text-label-sm text-text-muted">
        Tips and tax are part of the money received. Processing fees come out of your Stripe payout.
      </p>
      {totals.byProvider.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-on-surface-variant">
            <caption className="text-left font-label-md text-on-surface pb-2">
              Sold by provider, before tax
            </caption>
            <thead>
              <tr className="text-label-sm text-text-muted">
                <th className="py-1 font-normal">Provider</th>
                <th className="py-1 font-normal text-right">Services</th>
                <th className="py-1 font-normal text-right">Products</th>
                <th className="py-1 font-normal text-right">Tips</th>
              </tr>
            </thead>
            <tbody>
              {totals.byProvider.map((p, i) => (
                <tr key={i} className="border-t border-border-subtle">
                  <td className="py-2 text-on-surface">{p.name}</td>
                  <td className="py-2 text-right">{signedMoney(p.servicesCents)}</td>
                  <td className="py-2 text-right">{signedMoney(p.productsCents)}</td>
                  <td className="py-2 text-right">{signedMoney(p.tipsCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function AmountList({ rows }: { rows: [string, number][] }) {
  return (
    <dl className="flex flex-col gap-2 text-on-surface-variant">
      {rows.map(([label, cents]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt>{label}</dt>
          <dd className="text-on-surface">{signedMoney(cents)}</dd>
        </div>
      ))}
    </dl>
  );
}

const KIND_LABELS: Record<string, string> = { sale: "Sale", void: "Voided sale", refund: "Refund" };

function EntriesCard({ shopId, day }: { shopId: string; day: DaySales }) {
  const [toVoid, setToVoid] = useState<Entry | null>(null);
  const [toRefund, setToRefund] = useState<Entry | null>(null);
  const lastClosed = day.closings[0]?.closed_at;
  // Newest first: the one to correct is usually the last.
  const entries = [...day.entries].reverse();

  return (
    <section className={cardClass}>
      <h2 className="font-headline-md text-headline-md text-on-surface">Sales</h2>
      {entries.length === 0 && (
        <p className="text-on-surface-variant">
          No sales on this day. Check a client out from the schedule, or start a new sale.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {entries.map((entry) => {
          const corrections = day.corrections.filter((c) => c.corrects_sale_id === entry.id);
          const isVoided = corrections.some((c) => c.kind === "void");
          const canVoid = !corrections.length && day.date === day.today && !lastClosed;
          const left = refundLeft(entry, day);
          const canRefund = left.items.length > 0 || left.tipCents > 0;
          return (
            <li
              key={entry.id}
              className="border border-border-subtle rounded-lg p-4 flex flex-col gap-2"
            >
              <div className="flex justify-between gap-4 text-on-surface">
                <span className="min-w-0 break-words">
                  {KIND_LABELS[entry.kind]}: {entry.items.map((i) => i.name).join(", ") || "Tip"}
                </span>
                <span className="font-bold">{signedMoney(entry.due_cents)}</span>
              </div>
              <p className="text-label-sm text-text-muted">
                {formatShopTime(entry.created_at, day.timeZone, {
                  hour: "numeric",
                  minute: "2-digit",
                })}
                {entry.payments.map(
                  (p) =>
                    ` • ${METHOD_NAMES[p.method as SaleMethod]} ${signedMoney(p.amount_cents)}`,
                )}
                {entry.deposit_cents > 0 && ` • ${formatMoney(entry.deposit_cents)} paid online`}
                {lastClosed && entry.created_at > lastClosed && " • Added after closing"}
                {isVoided && " • Voided"}
              </p>
              {entry.kind === "sale" && !isVoided && (canVoid || canRefund) && (
                <div className="flex gap-2">
                  {canVoid && (
                    <button type="button" onClick={() => setToVoid(entry)} className={buttonClass}>
                      Void
                    </button>
                  )}
                  {canRefund && (
                    <button
                      type="button"
                      onClick={() => setToRefund(entry)}
                      className={buttonClass}
                    >
                      Refund
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {toVoid && <VoidDialog shopId={shopId} sale={toVoid} onClose={() => setToVoid(null)} />}
      {toRefund && (
        <RefundDialog
          shopId={shopId}
          sale={toRefund}
          left={refundLeft(toRefund, day)}
          onClose={() => setToRefund(null)}
        />
      )}
    </section>
  );
}

/** What hasn't been given back yet. */
function refundLeft(sale: Entry, day: DaySales) {
  const corrections = day.corrections.filter((c) => c.corrects_sale_id === sale.id);
  const givenItems = new Set(corrections.flatMap((c) => c.items.map((i) => i.corrects_item_id)));
  const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);
  return {
    items: sale.items.filter((item) => !givenItems.has(item.id)),
    tipCents: sale.tip_cents + sum(corrections.map((c) => c.tip_cents)),
    phoneCents: phoneCentsOf([sale, ...corrections]),
  };
}

/** What was paid by phone, less what has gone back to the card. */
function phoneCentsOf(entries: readonly Pick<Entry, "payments">[]): number {
  return entries
    .flatMap((entry) => entry.payments)
    .filter((payment) => payment.method === "phone")
    .reduce((total, payment) => total + payment.amount_cents, 0);
}

function useSaleChange(shopId: string, message: string, onDone: () => void) {
  const qc = useQueryClient();
  return {
    onSuccess: (saved: object) => {
      if ("refundError" in saved && saved.refundError) {
        toast.error(`${message} The money hasn't gone back to the card yet: try again above.`);
      } else toast.success(message);
      qc.invalidateQueries({ queryKey: ["day-sales", shopId] });
      qc.invalidateQueries({ queryKey: ["provider-range"] });
      onDone();
    },
    onError: (e: Error) => {
      toast.error(e.message);
      qc.invalidateQueries({ queryKey: ["day-sales", shopId] });
    },
  };
}

function VoidDialog({
  shopId,
  sale,
  onClose,
}: {
  shopId: string;
  sale: Entry;
  onClose: () => void;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const shopData = useShopData();
  const phoneCents = phoneCentsOf([sale]);
  const undo = useMutation({
    mutationFn: () => shopData.voidSale({ data: { shopId, saleId: sale.id, requestId } }),
    ...useSaleChange(shopId, "Sale voided.", onClose),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Void this sale?</DialogTitle>
        <DialogDescription>
          It's taken out of today's totals, and stays in your records as voided.
          {sale.booking_id && " The appointment can then be checked out again or cancelled."}{" "}
          {phoneCents > 0
            ? `${formatMoney(phoneCents)} goes back to your client's card. The processing fee isn't returned.`
            : sale.due_cents > 0 && `If you took ${formatMoney(sale.due_cents)}, give it back.`}
        </DialogDescription>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={buttonClass}>
            Keep sale
          </button>
          <button
            type="button"
            onClick={() => undo.mutate()}
            disabled={undo.isPending}
            className={primaryClass}
          >
            {undo.isPending ? "Voiding…" : "Void sale"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RefundDialog({
  shopId,
  sale,
  left,
  onClose,
}: {
  shopId: string;
  sale: Entry;
  left: ReturnType<typeof refundLeft>;
  onClose: () => void;
}) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [tip, setTip] = useState("");
  const [method, setMethod] = useState<SaleMethod>(left.phoneCents > 0 ? "phone" : "cash");
  const tipCents = parseMoney(tip);
  const amount =
    left.items.filter((i) => itemIds.includes(i.id)).reduce((sum, i) => sum + i.total_cents, 0) +
    (tipCents ?? 0);
  const problem =
    tipCents === null
      ? "Enter amounts like 12.50"
      : tipCents > left.tipCents
        ? `The tip left to refund is ${formatMoney(left.tipCents)}.`
        : null;
  const shopData = useShopData();
  const refund = useMutation({
    mutationFn: async () => {
      const data = { shopId, saleId: sale.id, requestId, itemIds, tipCents: tipCents ?? 0 };
      return method === "phone"
        ? shopData.refundPhoneSale({ data })
        : shopData.refundSale({ data: { ...data, method } });
    },
    ...useSaleChange(shopId, "Refund saved.", onClose),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Refund</DialogTitle>
        <DialogDescription>
          {method === "phone"
            ? "Choose what to give back. It goes to the card your client paid with. The processing fee isn't returned."
            : "Choose what to give back. This records the refund: hand over the cash, refund the card on your own reader, or send it back in your payment app."}
          {sale.deposit_cents > 0 &&
            ` ${formatMoney(sale.deposit_cents)} of this sale was paid online. You give that part back yourself too: it isn't returned through Stripe.`}
        </DialogDescription>
        <fieldset className="flex flex-col gap-2">
          {left.items.map((item) => (
            <label key={item.id} className="flex items-center gap-3 text-on-surface">
              <input
                type="checkbox"
                checked={itemIds.includes(item.id)}
                onChange={(e) =>
                  setItemIds((ids) =>
                    e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id),
                  )
                }
              />
              <span className="flex-1 min-w-0 break-words">{item.name}</span>
              <span>{formatMoney(item.total_cents)}</span>
            </label>
          ))}
        </fieldset>
        {left.tipCents > 0 && (
          <AmountInput
            label={`Tip to refund, up to ${formatMoney(left.tipCents)}`}
            value={tip}
            onChange={setTip}
          />
        )}
        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            Given back with
          </span>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as SaleMethod)}
            className="bg-surface-container border border-border-subtle rounded px-3 py-2 text-on-surface"
          >
            {left.phoneCents > 0 && <option value="phone">Back to their card</option>}
            {PAYMENT_METHODS.map((value) => (
              <option key={value} value={value}>
                {METHOD_NAMES[value]}
              </option>
            ))}
          </select>
        </label>
        {method === "phone" && amount > left.phoneCents && (
          <p className="text-on-surface">
            {formatMoney(left.phoneCents)} goes to the card. Give the other{" "}
            {formatMoney(amount - left.phoneCents)} back yourself.
          </p>
        )}
        {problem && <p className="text-error text-label-md">{problem}</p>}
        <button
          type="button"
          onClick={() => refund.mutate()}
          disabled={refund.isPending || problem !== null || amount <= 0}
          className={primaryClass}
        >
          {refund.isPending ? "Saving…" : `Refund ${formatMoney(amount)}`}
        </button>
      </DialogContent>
    </Dialog>
  );
}

function CloseDayCard({ shopId, day }: { shopId: string; day: DaySales }) {
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const countedCents = parseMoney(counted);
  const expected = day.totals.byMethod.cash;
  const shopData = useShopData();
  const close = useMutation({
    mutationFn: () =>
      shopData.closeDay({
        data: { shopId, date: day.date, countedCashCents: countedCents ?? 0, note },
      }),
    ...useSaleChange(shopId, "Day closed.", () => {
      setCounted("");
      setNote("");
    }),
  });
  return (
    <section className={cardClass}>
      <div className="flex flex-col gap-1">
        <h2 className="font-headline-md text-headline-md text-on-surface">Close the day</h2>
        <p className="text-on-surface-variant text-body-md">
          Count the cash in the drawer, without the change you started with. Expected:{" "}
          <strong data-testid="expected-cash">{signedMoney(expected)}</strong>
        </p>
      </div>
      {day.closings.map((c, i) => (
        <p key={c.id} className={i === 0 ? "text-on-surface" : "text-text-muted text-label-sm"}>
          {i === 0 ? "Closed" : "Earlier count"} at{" "}
          {formatShopTime(c.closed_at, day.timeZone, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
          : counted {formatMoney(c.counted_cash_cents)}, expected{" "}
          {signedMoney(c.expected_cash_cents)}, {difference(c)}
          {c.note && `. ${c.note}`}
        </p>
      ))}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <AmountInput label="Cash counted ($)" value={counted} onChange={setCounted} />
        <label className="flex flex-col gap-1">
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            Note (optional)
          </span>
          <input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            className="bg-surface-container border border-border-subtle rounded px-3 py-2 text-on-surface"
          />
        </label>
      </div>
      {countedCents === null && <p className="text-error">Enter amounts like 12.50</p>}
      <button
        type="button"
        onClick={() => close.mutate()}
        disabled={close.isPending || counted.trim() === "" || countedCents === null}
        className={`self-start ${primaryClass}`}
      >
        {close.isPending ? "Saving…" : day.closings.length ? "Close again" : "Close the day"}
      </button>
    </section>
  );
}

function difference(closing: DaySales["closings"][number]): string {
  const cents = closing.counted_cash_cents - closing.expected_cash_cents;
  if (cents === 0) return "no difference";
  return `${formatMoney(Math.abs(cents))} ${cents > 0 ? "over" : "short"}`;
}
