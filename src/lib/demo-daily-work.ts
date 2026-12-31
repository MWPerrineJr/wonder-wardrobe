/**
 * What the server answers on the owner's Sales, Expenses and Clients screens, calculated for the
 * sample shop (spec R35) with the same code. Loading is the only part that's different.
 */
import { accountantCsv } from "./accountant-csv.ts";
import { toShopDate } from "./booking-time.ts";
import { isMissingSale } from "./checked-out.ts";
import type { CheckoutContext } from "./checkout.functions.ts";
import { clientsWithContacts } from "./client-contacts.ts";
import type { getClientDetail } from "./clients.functions.ts";
import { clientKey, type ClientSummary } from "./clients.ts";
import type { DayClosing, DaySales } from "./daily-totals.functions.ts";
import { dayTotals, type OnlineBooking } from "./day-totals.ts";
import type { SampleRecords, SampleSale } from "./demo-shop.ts";
import {
  CLIENT_NOTES,
  MONTHLY_EXPENSES,
  SAMPLE_SHOP,
  SERVICES,
  TAX_RATE_THOUSANDTHS,
} from "./demo-story.ts";
import type { MonthExpenses } from "./expenses.functions.ts";
import type { MonthMoney } from "./month-totals.functions.ts";
import { monthTotals } from "./month-totals.ts";
import { addMonths, monthOf } from "./months.ts";
import { salesCsv } from "./sales-csv.ts";

const ZONE = SAMPLE_SHOP.timezone;
const THIS_YEAR = 2;
/** Until then, a new month has too little in it to show. */
const EARLY_DAYS = 7;
const CLOSED_AFTER_MS = 20 * 60_000;
/** What the cash count is off by, in turn. Most days it's right. */
const COUNTED_OFF_CENTS = [0, 0, -500, 0, 0, 0, 200];
const DAY_MS = 86_400_000;
const NOTE_FROM_VISITS = 3;

type ClientDetail = Awaited<ReturnType<typeof getClientDetail>>;

/** The day and month the screens open on: ones with a full story to show. */
export function startAt({ sales }: SampleRecords, today: string): { date: string; month: string } {
  const thisMonth = monthOf(today);
  return {
    date: sales.filter((sale) => sale.shop_date < today).at(-1)?.shop_date ?? today,
    month: Number(today.slice(8)) <= EARLY_DAYS ? addMonths(thisMonth, -1) : thisMonth,
  };
}

export function daySales(records: SampleRecords, date: string, today: string): DaySales {
  const entries = records.sales.filter((sale) => sale.shop_date === date);
  const online = onlineIn(records, (at) => toShopDate(at, ZONE) === date);
  const totals = dayTotals(entries, online);
  const closings = date < today ? closingsOf(entries, date, totals.byMethod.cash) : [];
  return {
    date,
    today,
    timeZone: ZONE,
    totals,
    entries,
    corrections: [],
    closings,
    phoneOwed: { count: 0, cents: 0 },
  };
}

function closingsOf(entries: SampleSale[], date: string, expected: number): DayClosing[] {
  const last = entries.at(-1);
  if (!last) return [];
  const turn = (Date.parse(date) / DAY_MS) % COUNTED_OFF_CENTS.length;
  return [
    {
      id: `closing-${date}`,
      expected_cash_cents: expected,
      counted_cash_cents: Math.max(0, expected + COUNTED_OFF_CENTS[turn]!),
      note: null,
      closed_at: new Date(Date.parse(last.created_at) + CLOSED_AFTER_MS).toISOString(),
    },
  ];
}

export function monthMoney(records: SampleRecords, month: string, thisMonth: string): MonthMoney {
  const isInMonth = (at: string) => monthOf(toShopDate(at, ZONE)) === month;
  const sales = records.sales.filter((sale) => monthOf(sale.shop_date) === month);
  const missing = records.bookings.filter(
    (b) => b.status === "completed" && isMissingSale(b) && isInMonth(b.starts_at),
  );
  return {
    month,
    thisMonth,
    totals: monthTotals(dayTotals(sales, onlineIn(records, isInMonth)), expensesIn(records, month)),
    missingSales: missing.length,
  };
}

/** As `loadOnlineBookings` finds for a real shop: money that moved in the day or the month. */
function onlineIn({ bookings }: SampleRecords, isIn: (at: string) => boolean): OnlineBooking[] {
  const moved = (at: string | null) => at !== null && isIn(at);
  return bookings
    .filter((b) => b.amount_paid_cents > 0)
    .map((b) => ({
      ...b,
      paidToday: moved(b.paid_at),
      refundedToday: moved(b.refunded_at),
      cancelledToday: moved(b.cancelled_at),
    }));
}

const expensesIn = ({ expenses }: SampleRecords, month: string) =>
  expenses.filter((expense) => monthOf(expense.expense_date) === month).reverse();

export function monthExpenses(records: SampleRecords, month: string, today: string): MonthExpenses {
  const startMonth = `${monthOf(records.expenses[0]?.expense_date ?? today)}-01`;
  return {
    today,
    month,
    expenses: expensesIn(records, month),
    repeating: [...MONTHLY_EXPENSES]
      .sort((a, b) => a.day - b.day)
      .map(({ category, supplier, day, dollars }) => ({
        id: `repeating-${category}`,
        category,
        supplier,
        amount_cents: dollars[THIS_YEAR] * 100,
        day_of_month: day,
        start_month: startMonth,
      })),
  };
}

export function clientList({ bookings, contacts }: SampleRecords, now: Date): ClientSummary[] {
  const emailOf = new Map(bookings.map((b) => [clientKey(b), b.customer_email]));
  return clientsWithContacts(bookings, contacts, now).map((client) => ({
    ...client,
    email: emailOf.get(client.key) ?? null,
  }));
}

export function clientDetail(
  { bookings, services, providers }: SampleRecords,
  customerId: string,
  walkInPhones: readonly string[],
): ClientDetail {
  const isWalkIn = walkInPhones.length > 0;
  const own = bookings.filter(
    (b) =>
      b.customer_id === customerId &&
      (b.source === "walk_in") === isWalkIn &&
      (!isWalkIn || walkInPhones.includes(b.customer_phone ?? "")),
  );
  const visits = own.filter((b) => b.status === "completed");
  const number = Number(customerId.replace(/\D/g, ""));
  const noted = isWalkIn ? undefined : visits[NOTE_FROM_VISITS - 1];
  return {
    bookings: own.reverse().map((b) => ({
      id: b.id,
      starts_at: b.starts_at,
      status: b.status,
      price_cents: b.price_cents,
      notes: null,
      service: services.find(({ id }) => id === b.service_id)?.name ?? null,
      provider: providers.find(({ id }) => id === b.provider_id)?.display_name ?? null,
    })),
    notes: noted
      ? [
          {
            id: `note-${customerId}`,
            body: CLIENT_NOTES[number % CLIENT_NOTES.length]!,
            created_at: noted.ends_at,
          },
        ]
      : [],
  };
}

/** For a new sale, at this year's prices. */
export function checkout({ providers }: SampleRecords): CheckoutContext {
  return {
    settings: {
      taxRateThousandths: TAX_RATE_THOUSANDTHS,
      taxServices: false,
      taxProducts: true,
      cashDiscountBasisPoints: 0,
    },
    services: SERVICES.map(({ id, name, dollars }) => ({
      id,
      name,
      price_cents: dollars[THIS_YEAR] * 100,
    })),
    providers,
    booking: null,
    // None: a code here would open a real person's payment page.
    paymentLinks: {},
    canPayByPhone: false,
  };
}

export const salesFile = ({ sales }: SampleRecords) => ({
  csv: salesCsv(sales, ZONE),
  count: sales.length,
});

export const accountantFile = ({ sales, bookings, expenses }: SampleRecords) =>
  accountantCsv({ sales, payments: bookings, phoneFees: [], expenses }, ZONE);
