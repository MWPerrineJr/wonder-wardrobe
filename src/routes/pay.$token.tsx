import { queryOptions, useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AmountInput } from "@/components/checkout-dialog";
import { formatMoney } from "@/lib/money";
import { parseMoney } from "@/lib/money-input";
import {
  getPhoneTicket,
  openPhonePaymentPage,
  type PhoneTicket,
} from "@/lib/phone-payments.functions";
import { signedMoney } from "@/lib/sale-labels";
import { MAX_TIP_CENTS, TIP_PERCENTS, tipForPercent } from "@/lib/phone-tips";

// A malformed token is just a bad link, not a server error.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHECK_EVERY_MS = 2_000;

const ticketQuery = (token: string) =>
  queryOptions({
    queryKey: ["phone-ticket", token],
    queryFn: async (): Promise<PhoneTicket | null> =>
      UUID_RE.test(token) ? getPhoneTicket({ data: { token } }) : null,
  });

export const Route = createFileRoute("/pay/$token")({
  staticData: { sitemap: false },
  // Stripe adds it on the way back, once the client has paid.
  validateSearch: (search: Record<string, unknown>): { paid?: 1 } =>
    Number(search["paid"]) === 1 ? { paid: 1 } : {},
  head: () => ({
    meta: [
      { title: "Pay your shop — The Standing Chair" },
      { name: "robots", content: "noindex" },
      // The address is the secret, so it isn't passed on to the next site.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  loader: ({ params, context }) => context.queryClient.ensureQueryData(ticketQuery(params.token)),
  errorComponent: () => (
    <Message title="We couldn't open this payment">
      Refresh the page, or ask the shop for another way to pay.
    </Message>
  ),
  component: PayPage,
});

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="glass-panel rounded-xl p-6 sm:p-8 w-full max-w-lg min-w-0 flex flex-col gap-5">
        {children}
      </div>
    </main>
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Shell>
      <h1 className="font-headline-md text-headline-md text-on-surface break-words">{title}</h1>
      <p className="text-on-surface-variant text-body-md">{children}</p>
    </Shell>
  );
}

function PayPage() {
  const { token } = Route.useParams();
  const { paid } = Route.useSearch();
  const { data: ticket } = useSuspenseQuery({
    ...ticketQuery(token),
    refetchInterval: ({ state }) =>
      paid && state.data?.status === "waiting" ? CHECK_EVERY_MS : false,
  });

  if (!ticket) {
    return (
      <Message title="This payment link isn't valid.">
        Ask the shop to show you the code again.
      </Message>
    );
  }
  const total = formatMoney(ticket.amountCents + ticket.tipCents);
  switch (ticket.status) {
    case "paid":
      return (
        <Message title={`Paid: ${total}`}>Thank you. {ticket.shopName} has your payment.</Message>
      );
    case "cancelled":
      return (
        <Message title="This payment has ended">
          Nothing was charged. Ask {ticket.shopName} to show you a new code.
        </Message>
      );
    case "refund_due":
    case "refunded":
      return (
        <Message title={`Your ${total} is going back to your card`}>
          {ticket.shopName} couldn&apos;t complete this sale. Banks can take 5 to 10 days to show a
          refund.
        </Message>
      );
    case "waiting":
      return paid ? (
        <Message title="Confirming your payment…">This takes a few seconds.</Message>
      ) : (
        <TipAndPay token={token} ticket={ticket} />
      );
  }
}

type TipChoice = (typeof TIP_PERCENTS)[number] | "other" | "none";

function TipAndPay({ token, ticket }: { token: string; ticket: PhoneTicket }) {
  const [choice, setChoice] = useState<TipChoice | null>(null);
  const [typed, setTyped] = useState("");
  const ticketState = useSuspenseQuery(ticketQuery(token));
  const tipCents = tipFor(choice, typed, ticket.tipBaseCents);
  const pay = useMutation({
    mutationFn: (tip: number) => openPhonePaymentPage({ data: { token, tipCents: tip } }),
    onSuccess: ({ url }) => {
      if (url) window.location.assign(url);
      else ticketState.refetch();
    },
  });
  // Stays off while the payment page loads, so a second tap can't open another.
  const isLeaving = pay.isPending || Boolean(pay.data?.url);

  return (
    <Shell>
      <h1 className="font-headline-md text-headline-md text-on-surface break-words">
        {ticket.shopName}
      </h1>
      <TicketList ticket={ticket} />
      <fieldset className="flex flex-col gap-2 min-w-0">
        <legend className="font-label-md text-on-surface mb-2">Add a tip?</legend>
        <div className="grid grid-cols-3 gap-2">
          {TIP_PERCENTS.map((percent) => (
            <TipButton
              key={percent}
              chosen={choice === percent}
              onChoose={() => setChoice(percent)}
            >
              <span className="font-bold">{percent}%</span>{" "}
              <span className="text-label-sm">
                {formatMoney(tipForPercent(ticket.tipBaseCents, percent))}
              </span>
            </TipButton>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <TipButton chosen={choice === "other"} onChoose={() => setChoice("other")}>
            Other
          </TipButton>
          <TipButton chosen={choice === "none"} onChoose={() => setChoice("none")}>
            No tip
          </TipButton>
        </div>
        {choice === "other" && <AmountInput label="Tip ($)" value={typed} onChange={setTyped} />}
      </fieldset>
      {pay.isError && (
        <p role="alert" className="text-error">
          {pay.error.message}
        </p>
      )}
      <button
        type="button"
        disabled={tipCents === null || isLeaving}
        onClick={() => tipCents !== null && pay.mutate(tipCents)}
        className="bg-primary text-on-primary rounded-lg px-5 py-4 font-label-md font-bold disabled:opacity-50"
      >
        {isLeaving ? "Opening…" : `Pay ${formatMoney(ticket.amountCents + (tipCents ?? 0))}`}
      </button>
      <p className="text-body-md text-on-surface-variant">
        {tipCents === null ? "Choose a tip or No tip to continue. " : ""}
        You pay on Stripe&apos;s secure page by card, Apple Pay or Google Pay.
      </p>
    </Shell>
  );
}

/** Null until there's an answer: nothing is chosen for the client. */
function tipFor(choice: TipChoice | null, typed: string, baseCents: number): number | null {
  if (choice === null) return null;
  if (choice === "none") return 0;
  if (choice !== "other") return tipForPercent(baseCents, choice);
  const cents = parseMoney(typed);
  return cents && cents <= MAX_TIP_CENTS ? cents : null;
}

function TipButton({
  chosen,
  onChoose,
  children,
}: {
  chosen: boolean;
  onChoose: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={`rounded-lg border px-2 py-3 font-label-md flex flex-col items-center justify-center min-w-0 ${
        chosen
          ? "border-primary bg-primary/10 text-primary"
          : "border-border-subtle text-on-surface"
      }`}
    >
      {children}
    </button>
  );
}

function TicketList({ ticket }: { ticket: PhoneTicket }) {
  const extras: [string, number][] = [
    ["Discount", -ticket.discountCents],
    ["Tax", ticket.taxCents],
    ["Paid online already", -ticket.depositCents],
  ];
  return (
    <dl className="flex flex-col gap-2 text-on-surface-variant">
      {ticket.items.map((item, i) => (
        <Row
          key={i}
          label={item.quantity > 1 ? `${item.quantity} x ${item.name}` : item.name}
          cents={item.cents}
        />
      ))}
      {extras
        .filter(([, cents]) => cents !== 0)
        .map(([label, cents]) => (
          <Row key={label} label={label} cents={cents} />
        ))}
      <div className="border-t border-border-subtle pt-2 text-on-surface font-bold">
        <Row label="To pay" cents={ticket.amountCents} />
      </div>
    </dl>
  );
}

function Row({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="min-w-0 break-words">{label}</dt>
      <dd>{signedMoney(cents)}</dd>
    </div>
  );
}
