import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PaymentCode } from "@/components/payment-code";
import { PhonePaymentWait } from "@/components/phone-payment-wait";
import { useShopData } from "@/hooks/use-shop-data";
import type { CheckoutContext } from "@/lib/checkout.functions";
import { formatMoney } from "@/lib/money";
import type { CheckoutLine } from "@/lib/checkout.schemas";
import { parseMoney } from "@/lib/money-input";
import { PAYMENT_APPS, type PaymentApp } from "@/lib/payment-links";
import { MIN_PHONE_PAYMENT_CENTS } from "@/lib/phone-tips";
import type { StartedPhonePayment } from "@/lib/phone-payments.functions";
import { METHOD_NAMES, signedMoney } from "@/lib/sale-labels";
import {
  isPaidInCash,
  PAYMENT_METHODS,
  paymentsMatch,
  saleTotals,
  type PaymentMethod,
  type SaleMethod,
  type SalePayment,
  type SaleTotals,
  type TicketLine,
} from "@/lib/sale-totals";

const APPS = PAYMENT_APPS.map(({ app }) => app);
type Choice = SaleMethod | "split";
const isApp = (method: Choice | null): method is PaymentApp => APPS.some((app) => app === method);

const inputClass =
  "bg-surface-container border border-border-subtle rounded px-3 py-2 text-on-surface focus:border-primary focus:outline-none";
const smallButton =
  "border border-border-subtle rounded px-3 py-2 text-label-sm text-on-surface hover:border-primary disabled:opacity-50";

export function CheckoutDialog({
  shopId,
  bookingId,
  onClose,
}: {
  shopId: string;
  bookingId: string | null;
  onClose: () => void;
}) {
  const shopData = useShopData();
  const checkout = useQuery({
    queryKey: ["checkout", shopId, bookingId],
    queryFn: () => shopData.getCheckout({ data: { shopId, bookingId } }),
    // Prices and the deposit must be today's, not the last ticket's.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const customer = checkout.data?.booking?.customerName;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto pb-0">
        <DialogTitle>{customer ? `Check out: ${customer}` : "New sale"}</DialogTitle>
        <DialogDescription className="sr-only">
          Add what was sold, then choose how it was paid.
        </DialogDescription>
        {checkout.isPending ? (
          <p className="text-on-surface-variant">Loading…</p>
        ) : checkout.isError ? (
          <p className="text-error">{checkout.error.message}</p>
        ) : (
          <TicketForm
            shopId={shopId}
            context={checkout.data}
            onChanged={() => checkout.refetch()}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Line = CheckoutLine & { key: string };

function TicketForm({
  shopId,
  context,
  onChanged,
  onClose,
}: {
  shopId: string;
  context: CheckoutContext;
  onChanged: () => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const shopData = useShopData();
  const { booking, paymentLinks, canPayByPhone } = context;
  // An app is offered once the shop has saved its link.
  const methods = PAYMENT_METHODS.filter((m) => !isApp(m) || paymentLinks[m]);
  // One per ticket: pressing Finish again after a lost connection can't sell it twice.
  const [requestId] = useState(() => crypto.randomUUID());
  const [lines, setLines] = useState<Line[]>(() =>
    booking ? [{ key: "booked", type: "booked", providerId: booking.providerId }] : [],
  );
  const [discount, setDiscount] = useState("");
  const [tip, setTip] = useState("");
  const [tipProviderId, setTipProviderId] = useState<string | null>(booking?.providerId ?? null);
  const [method, setMethod] = useState<Choice | null>(null);
  const [phonePayment, setPhonePayment] = useState<StartedPhonePayment | null>(null);
  const [split, setSplit] = useState<Record<PaymentMethod, string>>({
    cash: "",
    own_card: "",
    cash_app: "",
    venmo: "",
    paypal: "",
    square: "",
    other: "",
  });

  const update = (key: string, change: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? ({ ...l, ...change } as Line) : l)));
  const add = (line: CheckoutLine) =>
    setLines((all) => [...all, { ...line, key: crypto.randomUUID() }]);

  const discountCents = parseMoney(discount);
  const tipCents = parseMoney(tip);
  const priced = lines.map((line) => pricedLine(line, context));
  const ticket = (paidInCash: boolean) =>
    ticketTotals(priced, discountCents, tipCents, paidInCash, context);

  const splitPayments = methods.map((m) => ({ method: m, amountCents: parseMoney(split[m]) }));
  const splitIsValid = splitPayments.every((p) => p.amountCents !== null);
  const typedPayments = splitPayments.filter((p): p is SalePayment => Boolean(p.amountCents));
  const totals = ticket(method === "split" ? isPaidInCash(typedPayments) : method === "cash");
  const due = totals?.dueCents ?? 0;
  const payments: SalePayment[] =
    method === "split"
      ? typedPayments
      : method && method !== "phone" && due > 0
        ? [{ method, amountCents: due }]
        : [];

  const problem = !lines.length
    ? null
    : discountCents === null || tipCents === null || !splitIsValid
      ? "Enter amounts like 12.50"
      : !totals
        ? "The discount is more than the services and products."
        : due < 0
          ? "The online deposit is more than the total. Lower the discount."
          : method === "phone"
            ? phoneProblem(due, tipCents)
            : method === "split" && !paymentsMatch(payments, due)
              ? `The payments must add up to ${formatMoney(due)}.`
              : null;
  const ready =
    lines.length > 0 && !problem && (method === "phone" || paymentsMatch(payments, due));

  const ticketInput = {
    shopId,
    bookingId: booking?.id ?? null,
    requestId,
    lines: lines.map(({ key: _key, ...line }) => line),
    discountCents: discountCents ?? 0,
    tipProviderId,
    expectedDueCents: due,
  };
  const onError = (e: Error) => {
    toast.error(e.message);
    onChanged();
  };
  const showCode = useMutation({
    mutationFn: () => shopData.startPhonePayment({ data: ticketInput }),
    onSuccess: setPhonePayment,
    onError,
  });

  const finish = useMutation({
    mutationFn: () =>
      shopData.completeSale({
        data: { ...ticketInput, tipCents: tipCents ?? 0, payments },
      }),
    onSuccess: () => {
      toast.success("Sale saved.");
      qc.invalidateQueries({ queryKey: ["provider-range"] });
      qc.invalidateQueries({ queryKey: ["day-sales", shopId] });
      onClose();
    },
    onError,
  });
  const save = method === "phone" ? showCode : finish;

  const cashDue = ticket(true)?.dueCents;
  const cardDue = ticket(false)?.dueCents;

  if (phonePayment) {
    return (
      <PhonePaymentWait
        shopId={shopId}
        payment={phonePayment}
        onCancelled={() => setPhonePayment(null)}
        onDone={onClose}
      />
    );
  }
  return (
    <form
      className="flex flex-col gap-4 min-w-0"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !save.isPending) save.mutate();
      }}
    >
      <ul className="flex flex-col gap-3">
        {lines.map((line, i) => (
          <li key={line.key} className="flex flex-col gap-2 border-b border-border-subtle pb-3">
            <div className="flex justify-between gap-3 text-on-surface">
              <span className="font-label-md break-words min-w-0">{priced[i].name}</span>
              <span>{formatMoney(priced[i].unitPriceCents * priced[i].quantity)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ProviderSelect
                label={`Who did ${priced[i].name}`}
                value={line.providerId}
                providers={context.providers}
                onChange={(providerId) => update(line.key, { providerId })}
              />
              {line.type !== "booked" && (
                <input
                  type="number"
                  min={1}
                  max={99}
                  aria-label={`Quantity of ${priced[i].name}`}
                  value={line.quantity}
                  onChange={(e) =>
                    update(line.key, {
                      quantity: Math.min(99, Math.max(1, Math.trunc(Number(e.target.value)) || 1)),
                    })
                  }
                  className={`${inputClass} w-20`}
                />
              )}
              <button
                type="button"
                aria-label={`Remove ${priced[i].name}`}
                onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                className={smallButton}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      <select
        aria-label="Add service"
        value=""
        onChange={(e) =>
          add({
            type: "service",
            serviceId: e.target.value,
            quantity: 1,
            providerId: booking?.providerId ?? null,
          })
        }
        className={inputClass}
      >
        <option value="">+ Add service</option>
        {context.services.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({formatMoney(s.price_cents)})
          </option>
        ))}
      </select>
      <AddProduct onAdd={add} />

      <div className="grid grid-cols-2 gap-3">
        <AmountInput label="Discount ($)" value={discount} onChange={setDiscount} />
        <AmountInput label="Tip ($)" value={tip} onChange={setTip} />
      </div>
      {(Boolean(tipCents) || method === "phone") && (
        <div className="flex items-center gap-3">
          <span className="text-label-md text-on-surface-variant shrink-0">Tip goes to</span>
          <ProviderSelect
            label="Tip goes to"
            value={tipProviderId}
            providers={context.providers}
            onChange={setTipProviderId}
          />
        </div>
      )}

      {totals && lines.length > 0 && <TotalsList totals={totals} context={context} />}

      {lines.length > 0 && (due > 0 || method) && (
        <fieldset className="grid grid-cols-2 gap-2 min-w-0">
          <legend className="font-label-md text-label-md text-on-surface-variant mb-2">
            Paid with
          </legend>
          {[...(canPayByPhone ? (["phone"] as const) : []), ...methods, "split" as const].map(
            (m) => (
              <button
                key={m}
                type="button"
                aria-pressed={method === m}
                onClick={() => setMethod(m)}
                className={`rounded-lg border px-3 py-3 font-label-md ${
                  method === m
                    ? "border-primary bg-primary/10 text-primary font-bold"
                    : "border-border-subtle text-on-surface"
                }`}
              >
                {m === "split" ? "Split" : METHOD_NAMES[m]}
              </button>
            ),
          )}
        </fieldset>
      )}
      {due > 0 && !shopData.isSample && !canPayByPhone && (
        <p className="text-body-md text-on-surface-variant">
          To have clients pay by card on their own phone, connect payouts and accept the processing
          fee on the dashboard&apos;s Payments tab.
        </p>
      )}
      {due > 0 && !shopData.isSample && !methods.some(isApp) && (
        <p className="text-body-md text-on-surface-variant">
          To take Cash App, Venmo, PayPal or Square here, save your links on the dashboard&apos;s
          Payments tab.
        </p>
      )}
      {method !== "cash" && cashDue !== undefined && cardDue !== undefined && cashDue < cardDue && (
        <p className="text-label-sm text-text-muted">All in cash: {formatMoney(cashDue)}</p>
      )}
      {method === "split" && (
        <div className="grid grid-cols-3 gap-2">
          {methods.map((m) => (
            <AmountInput
              key={m}
              label={`${METHOD_NAMES[m]} ($)`}
              value={split[m]}
              onChange={(value) => setSplit((all) => ({ ...all, [m]: value }))}
            />
          ))}
        </div>
      )}

      {ready &&
        payments.map(({ method: app, amountCents }) => {
          const link = isApp(app) && paymentLinks[app];
          return link ? (
            <PaymentCode key={app} app={app} link={link} amountCents={amountCents} />
          ) : null;
        })}

      {/* Stays in reach while a long ticket scrolls behind it. */}
      <div className="sticky bottom-0 bg-background pt-3 pb-6 flex flex-col gap-2">
        {problem && <p className="text-error text-label-md">{problem}</p>}
        <button
          type="submit"
          disabled={!ready || save.isPending}
          className="bg-primary text-on-primary rounded-lg px-5 py-3 font-label-md font-bold disabled:opacity-50"
        >
          {save.isPending
            ? "Saving…"
            : `${finishLabel(method, due)}: ${formatMoney(Math.max(0, due))}`}
        </button>
      </div>
    </form>
  );
}

function finishLabel(method: Choice | null, due: number): string {
  if (method === "phone") return "Show code";
  return isApp(method) && due > 0 ? "I got it" : "Finish sale";
}

function phoneProblem(due: number, tipCents: number): string | null {
  if (tipCents > 0) return "Clear the tip: your client chooses it on their phone.";
  return due < MIN_PHONE_PAYMENT_CENTS
    ? `Pay by phone starts at ${formatMoney(MIN_PHONE_PAYMENT_CENTS)}.`
    : null;
}

function pricedLine(line: Line, context: CheckoutContext): TicketLine & { name: string } {
  if (line.type === "product") {
    const { name, unitPriceCents, quantity } = line;
    return { kind: "product", name, unitPriceCents, quantity };
  }
  if (line.type === "booked") {
    return {
      kind: "service",
      name: context.booking?.serviceName ?? "Service",
      unitPriceCents: context.booking?.priceCents ?? 0,
      quantity: 1,
    };
  }
  const service = context.services.find((s) => s.id === line.serviceId);
  return {
    kind: "service",
    name: service?.name ?? "Removed service",
    unitPriceCents: service?.price_cents ?? 0,
    quantity: line.quantity,
  };
}

/** Null while an amount is mistyped, or the discount is too large. */
function ticketTotals(
  lines: readonly TicketLine[],
  discountCents: number | null,
  tipCents: number | null,
  paidInCash: boolean,
  context: CheckoutContext,
): SaleTotals | null {
  if (discountCents === null || tipCents === null) return null;
  const depositCents = context.booking?.depositCents ?? 0;
  try {
    return saleTotals(
      { lines, discountCents, tipCents, depositCents, paidInCash },
      context.settings,
    );
  } catch {
    return null;
  }
}

function TotalsList({ totals, context }: { totals: SaleTotals; context: CheckoutContext }) {
  const rate = context.settings.taxRateThousandths / 1_000;
  const rows: [string, number][] = [
    ["Services and products", totals.subtotalCents],
    ["Discount", -totals.discountCents],
    ["Cash discount", -totals.cashDiscountCents],
    [`Tax (${rate}%)`, totals.taxCents],
    ["Tip", totals.tipCents],
    ["Paid online already", -totals.depositCents],
  ];
  return (
    <dl className="flex flex-col gap-1 text-on-surface-variant">
      {rows
        .filter(([, cents]) => cents !== 0)
        .map(([label, cents]) => (
          <div key={label} className="flex justify-between">
            <dt>{label}</dt>
            <dd>{signedMoney(cents)}</dd>
          </div>
        ))}
      <div className="flex justify-between border-t border-border-subtle pt-2 text-on-surface font-bold">
        <dt>To pay</dt>
        <dd data-testid="to-pay">{signedMoney(totals.dueCents)}</dd>
      </div>
    </dl>
  );
}

function AddProduct({ onAdd }: { onAdd: (line: CheckoutLine) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const unitPriceCents = parseMoney(price);
  const canAdd = name.trim() !== "" && price.trim() !== "" && unitPriceCents !== null;
  const addProduct = () => {
    if (!canAdd) return;
    onAdd({ type: "product", name: name.trim(), unitPriceCents, quantity: 1, providerId: null });
    setName("");
    setPrice("");
  };
  // Enter adds the product instead of finishing the sale.
  const addOnEnter = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addProduct();
  };
  return (
    <div className="flex flex-wrap gap-2">
      <input
        aria-label="Product name"
        placeholder="Product"
        maxLength={120}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={addOnEnter}
        className={`${inputClass} flex-1 min-w-32`}
      />
      <input
        aria-label="Product price"
        placeholder="0.00"
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        onKeyDown={addOnEnter}
        className={`${inputClass} w-24`}
      />
      <button type="button" onClick={addProduct} disabled={!canAdd} className={smallButton}>
        Add product
      </button>
    </div>
  );
}

export function AmountInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 min-w-0">
      <span className="font-label-sm text-label-sm text-on-surface-variant">{label}</span>
      <input
        inputMode="decimal"
        placeholder="0.00"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} w-full`}
      />
    </label>
  );
}

function ProviderSelect({
  label,
  value,
  providers,
  onChange,
}: {
  label: string;
  value: string | null;
  providers: CheckoutContext["providers"];
  onChange: (id: string | null) => void;
}) {
  // Someone who has left can still be on an old appointment.
  const choices = providers.filter((p) => p.is_active || p.id === value);
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={`${inputClass} flex-1 min-w-0`}
    >
      <option value="">Shop (no provider)</option>
      {choices.map((p) => (
        <option key={p.id} value={p.id}>
          {p.display_name}
        </option>
      ))}
    </select>
  );
}
