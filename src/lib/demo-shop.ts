/**
 * Three years of made-up records for the demo (spec R35), in the shapes the database gives real
 * ones, so the app's own calculations work on them. The date and one seed decide everything.
 */
import type { BookingRow, FeedbackRow, SurveyInvite } from "./analytics-build.ts";
import { amountDueCents } from "./booking-money.ts";
import { addDays, toInstant, toShopDate } from "./booking-time.ts";
import type { ContactRow } from "./client-contacts.ts";
import type { DaySales } from "./daily-totals.functions.ts";
import {
  AREA_CODES,
  BARBERS,
  demand,
  DEPOSIT_PERCENT,
  EXTRAS_AFTER_MONTHS,
  FIRST_NAMES,
  HISTORY_MONTHS,
  HOLIDAYS,
  HOURS,
  LAST_NAMES,
  MONTHLY_EXPENSES,
  PRODUCTS,
  REVIEW_SENTIMENTS,
  SAMPLE_SHOP,
  SERVICES,
  TAX_RATE_THOUSANDTHS,
  WAGES_SHARE,
  yearOf,
  type Barber,
  type Service,
} from "./demo-story.ts";
import { addMonths, lastDayOf, monthOf } from "./months.ts";
import { processingFeeCents } from "./processing-fee.ts";
import { toMinutes } from "./slot-grid.ts";

const SEED = 20261230;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const FREE_STEP_MINUTES = 30;
/** How far ahead clients book. */
const DAYS_AHEAD = 12;
/** How much less full each further day is. */
const FURTHER_AHEAD = 0.075;

const CANCELLED_SHARE = 0.052;
const NO_SHOW_SHARE = 0.032;
const STAYS_AFTER_FIRST = 0.82;
const STAYS_AFTER_LATER = 0.991;
/** Some new clients come even while regulars are waiting. */
const NEW_SHARE = 0.025;
/** When there's room, a regular may come this many days sooner, as before the holidays. */
const DAYS_EARLY = 10;
const WALK_IN_SHARE = 0.2;
const OWNER_LOGIN = "sample-owner";

const PRODUCT_SHARE = 0.16;
const DEPOSIT_SHARE = 0.55;
const TIP_SHARES = [0, 0.15, 0.18, 0.2, 0.2, 0.25];

const ANSWERS_SURVEY = 0.42;
/** Out of 100, from 1 to 5 stars. */
const STARS = [2, 3, 7, 28, 60];

const CONTACTS_FOR_DAYS = 75;
const CONTACTS_PER_DAY = 1;
const COMES_BACK = 0.36;
const LONG_GONE_DAYS = 48;

export type SampleSale = DaySales["entries"][number] & { booking_id: string };

export type SampleBooking = Omit<BookingRow, "sales"> & {
  created_at: string;
  customer_email: string | null;
  payment_status: string;
  amount_paid_cents: number;
  refunded_cents: number;
  processing_fee_cents: number | null;
  paid_at: string | null;
  refunded_at: string | null;
  cancelled_at: string | null;
  sales: SampleSale[];
};

export type SampleExpense = {
  id: string;
  expense_date: string;
  category: string;
  supplier: string;
  note: null;
  amount_cents: number;
};

export type SampleRecords = {
  bookings: SampleBooking[];
  sales: SampleSale[];
  invites: SurveyInvite[];
  feedback: (FeedbackRow & { created_at: string })[];
  contacts: (ContactRow & { created_at: string })[];
  expenses: SampleExpense[];
  hours: typeof HOURS;
  services: { id: string; name: string }[];
  providers: { id: string; display_name: string; is_active: boolean }[];
};

type Client = {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  walkIn: boolean;
  barber: Barber;
  daysBetween: number;
  favourite: Service;
  visits: number;
  lastBookingId: string;
  /** When they last came and don't plan to come again, or null. */
  goneSince: number | null;
  contactedAt: number;
};

type Day = {
  index: number;
  date: string;
  /** Midnight, by the offset the shop's clock has during opening hours. */
  startMs: number;
  weekday: number;
  month: number;
  monthsOpen: number;
  /** Zero until today. */
  ahead: number;
};

type Random = () => number;

/** Mulberry32: small, and the same in every browser. */
function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (ms: number): string => new Date(ms).toISOString();

/** An index, by how much each entry weighs next to the others. */
function pickIndex(weights: readonly number[], random: Random): number {
  let left = random() * weights.reduce((a, b) => a + b, 0);
  const index = weights.findIndex((weight) => (left -= weight) < 0);
  return index === -1 ? weights.length - 1 : index;
}

const pick = <Item>(items: readonly Item[], random: Random): Item =>
  items[Math.floor(random() * items.length)]!;

class Simulation {
  readonly records: SampleRecords = {
    bookings: [],
    sales: [],
    invites: [],
    feedback: [],
    contacts: [],
    expenses: [],
    hours: HOURS,
    services: SERVICES.map(({ id, name }) => ({ id, name })),
    providers: BARBERS.map(({ id, name }) => ({ id, display_name: name, is_active: true })),
  };
  private readonly random = seededRandom(SEED);
  private readonly nowMs: number;
  private readonly clients: Client[] = [];
  /** Who wants to come, by barber, longest waiting first. */
  private readonly waiting = new Map<string, Client[]>(BARBERS.map((b) => [b.id, []]));
  /** Who wants to come from a day on, by its index. */
  private readonly dueOn = new Map<number, Client[]>();
  private readonly wages = new Map<string, number>();

  constructor(now: Date) {
    this.nowMs = now.getTime();
  }

  run(): SampleRecords {
    for (const day of shopDays(new Date(this.nowMs))) {
      for (const client of this.dueOn.get(day.index) ?? []) {
        this.waiting.get(client.barber.id)!.push(client);
      }
      if (day.ahead <= 0) this.addExpenses(day);
      this.openShop(day);
      if (day.ahead <= 0) this.payWages(day);
    }
    this.records.bookings.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    this.records.sales.sort((a, b) => a.created_at.localeCompare(b.created_at));
    this.records.contacts.reverse();
    return this.records;
  }

  private openShop(day: Day) {
    if (HOURS[day.weekday]!.is_closed || HOLIDAYS.includes(day.date.slice(5))) return;
    if (day.ahead <= 0 && day.ahead > -CONTACTS_FOR_DAYS) this.contactClients(day);
    for (const barber of BARBERS) {
      if (day.monthsOpen >= barber.joinedAfterMonths) this.fillChair(day, barber);
    }
  }

  private fillChair(day: Day, barber: Barber) {
    const hours = HOURS[day.weekday]!;
    const close = toMinutes(hours.close_time);
    let minute = toMinutes(hours.open_time);
    while (minute < close) {
      const chance =
        demand({ ...day, hour: Math.floor(minute / 60), barber }) *
        (1 - Math.max(day.ahead, 0) * FURTHER_AHEAD);
      const isTaken = this.random() < chance;
      const client = isTaken ? this.nextClient(day, barber) : null;
      const service = client ? this.chooseService(client) : null;
      if (!client || !service || minute + service.minutes > close) {
        if (client) this.waiting.get(barber.id)!.unshift(client);
        minute += FREE_STEP_MINUTES;
        continue;
      }
      this.addBooking({ day, client, service, startMs: day.startMs + minute * MINUTE_MS });
      minute += service.minutes;
    }
  }

  private nextClient(day: Day, barber: Barber): Client {
    if (this.random() < NEW_SHARE) return this.newClient(barber);
    return (
      this.waiting.get(barber.id)!.shift() ??
      this.earlyClient(day, barber) ??
      this.newClient(barber)
    );
  }

  private earlyClient(day: Day, barber: Barber): Client | null {
    for (let index = day.index + 1; index <= day.index + DAYS_EARLY; index += 1) {
      const due = this.dueOn.get(index) ?? [];
      const found = due.findIndex((client) => client.barber.id === barber.id);
      if (found !== -1) return due.splice(found, 1)[0]!;
    }
    return null;
  }

  private newClient(barber: Barber): Client {
    const { random } = this;
    const number = this.clients.length;
    const first = pick(FIRST_NAMES, random);
    const last = pick(LAST_NAMES, random);
    const walkIn = random() < WALK_IN_SHARE;
    const areaCode = AREA_CODES[Math.floor(number / 100) % AREA_CODES.length];
    const client: Client = {
      id: `client-${number}`,
      name: `${first} ${last}`,
      email: walkIn ? null : `${first}.${last}${number}@example.com`.toLowerCase(),
      phone: `(${areaCode}) 555-01${String(number % 100).padStart(2, "0")}`,
      walkIn,
      barber,
      daysBetween: 14 + Math.floor(random() * 25),
      favourite:
        SERVICES[
          pickIndex(
            SERVICES.map((s) => s.weight),
            random,
          )
        ]!,
      visits: 0,
      lastBookingId: "",
      goneSince: null,
      contactedAt: 0,
    };
    this.clients.push(client);
    return client;
  }

  private chooseService(client: Client): Service {
    return this.random() < 0.8 ? client.favourite : pick(SERVICES, this.random);
  }

  private addBooking(at: { day: Day; client: Client; service: Service; startMs: number }) {
    const { day, client, service, startMs } = at;
    const endMs = startMs + service.minutes * MINUTE_MS;
    const roll = this.random();
    const isOver = endMs <= this.nowMs;
    const outcome =
      roll < CANCELLED_SHARE
        ? "cancelled"
        : roll < CANCELLED_SHARE + NO_SHOW_SHARE
          ? "no_show"
          : "completed";
    const madeMs = this.madeAt(client, startMs);
    const booking: SampleBooking = {
      id: `booking-${this.records.bookings.length}`,
      starts_at: iso(startMs),
      ends_at: iso(endMs),
      status: isOver ? outcome : "confirmed",
      price_cents: service.dollars[yearOf(day.monthsOpen)] * 100,
      service_id: service.id,
      provider_id: client.barber.id,
      // A walk-in's booking belongs to the owner's account, as in the app.
      customer_id: client.walkIn ? OWNER_LOGIN : client.id,
      customer_name: client.name,
      customer_phone: client.phone,
      customer_email: client.email,
      source: client.walkIn ? "walk_in" : "online",
      created_at: iso(madeMs),
      payment_status: "not_required",
      amount_paid_cents: 0,
      refunded_cents: 0,
      processing_fee_cents: null,
      paid_at: null,
      refunded_at: null,
      cancelled_at: null,
      sales: [],
    };
    this.takeDeposit(booking, day);
    this.finish(booking, { day, client, service, endMs });
    this.records.bookings.push(booking);
    client.lastBookingId = booking.id;
    this.planNextVisit(client, day, outcome);
  }

  /** Some days before, but for the coming days not later than now, and after a message to come back. */
  private madeAt(client: Client, startMs: number): number {
    const leadMs = (client.walkIn ? 0.02 : 0.5 + this.random() * 7) * DAY_MS;
    const planned = startMs - leadMs;
    const made = planned < this.nowMs ? planned : this.nowMs - leadMs / 2;
    const latest = Math.min(startMs, this.nowMs) - MINUTE_MS;
    return Math.min(Math.max(made, client.contactedAt + HOUR_MS), latest);
  }

  private takeDeposit(booking: SampleBooking, day: Day) {
    const wantsDeposit = this.random() < DEPOSIT_SHARE;
    if (!wantsDeposit || booking.source === "walk_in" || day.monthsOpen < EXTRAS_AFTER_MONTHS) {
      return;
    }
    booking.payment_status = "paid";
    booking.amount_paid_cents = amountDueCents(booking.price_cents, "deposit", DEPOSIT_PERCENT);
    booking.processing_fee_cents = processingFeeCents(booking.amount_paid_cents);
    booking.paid_at = booking.created_at;
  }

  /** The random numbers are drawn whatever the outcome, so the past doesn't change as time goes on. */
  private finish(
    booking: SampleBooking,
    at: { day: Day; client: Client; service: Service; endMs: number },
  ) {
    const rolls = {
      tip: pick(TIP_SHARES, this.random),
      buys: this.random() < PRODUCT_SHARE,
      product: pick(PRODUCTS, this.random),
      cash: this.random() < 0.3,
      answers: this.random() < ANSWERS_SURVEY,
      stars: pickIndex(STARS, this.random) + 1,
    };
    if (booking.status === "cancelled") this.cancel(booking);
    if (booking.status !== "completed") return;
    this.checkOut(booking, { ...at, ...rolls });
    if (!at.client.walkIn) this.sendSurvey(booking, at.endMs, rolls);
  }

  private cancel(booking: SampleBooking) {
    const createdMs = Date.parse(booking.created_at);
    const cancelled = iso((createdMs + Date.parse(booking.starts_at)) / 2);
    booking.cancelled_at = cancelled;
    if (booking.amount_paid_cents === 0) return;
    booking.payment_status = "refunded";
    booking.refunded_cents = booking.amount_paid_cents;
    booking.refunded_at = cancelled;
  }

  private checkOut(
    booking: SampleBooking,
    sold: {
      day: Day;
      client: Client;
      service: Service;
      endMs: number;
      tip: number;
      buys: boolean;
      product: (typeof PRODUCTS)[number];
      cash: boolean;
    },
  ) {
    const { barber } = sold.client;
    const by = { provider_id: barber.id, provider_name: barber.name, quantity: 1 };
    const cents = booking.price_cents;
    const saleId = `sale-${this.records.sales.length}`;
    const line = (position: number) => ({
      ...by,
      id: `${saleId}-${position}`,
      corrects_item_id: null,
      position,
    });
    const items: SampleSale["items"][number][] = [
      { ...line(1), kind: "service", name: sold.service.name, total_cents: cents, tax_cents: 0 },
    ];
    if (sold.buys && sold.day.monthsOpen >= EXTRAS_AFTER_MONTHS) {
      const price = sold.product.dollars * 100;
      const tax = Math.round((price * TAX_RATE_THOUSANDTHS) / 100_000);
      items.push({
        ...line(2),
        kind: "product",
        name: sold.product.name,
        total_cents: price + tax,
        tax_cents: tax,
      });
    }
    const tip = Math.round((cents * sold.tip) / 100) * 100;
    const total = items.reduce((sum, item) => sum + item.total_cents, 0) + tip;
    const taxCents = items.reduce((sum, item) => sum + item.tax_cents, 0);
    const due = total - booking.amount_paid_cents;
    const sale: SampleSale = {
      id: saleId,
      booking_id: booking.id,
      kind: "sale",
      corrects_sale_id: null,
      shop_date: sold.day.date,
      // Just before the end, so no sale is ever made at this very moment.
      created_at: iso(sold.endMs - MINUTE_MS),
      subtotal_cents: total - tip - taxCents,
      discount_cents: 0,
      cash_discount_cents: 0,
      total_cents: total,
      deposit_cents: booking.amount_paid_cents,
      due_cents: due,
      tax_cents: taxCents,
      tip_cents: tip,
      tip_provider_id: barber.id,
      tip_provider_name: barber.name,
      items,
      payments: [{ method: sold.cash ? "cash" : "own_card", amount_cents: due }],
    };
    booking.sales.push(sale);
    this.records.sales.push(sale);
    this.wages.set(barber.id, (this.wages.get(barber.id) ?? 0) + cents * WAGES_SHARE + tip);
  }

  /** Sent the day after, and answered some hours later. */
  private sendSurvey(
    booking: SampleBooking,
    endMs: number,
    { answers, stars }: { answers: boolean; stars: number },
  ) {
    const sentMs = endMs + DAY_MS;
    if (sentMs > this.nowMs) return;
    const answeredMs = sentMs + 5 * HOUR_MS;
    const hasAnswer = answers && answeredMs <= this.nowMs;
    const feedbackId = hasAnswer ? `feedback-${this.records.feedback.length}` : null;
    this.records.invites.push({
      id: `invite-${booking.id}`,
      provider_id: booking.provider_id,
      sent_at: iso(sentMs),
      responded_at: hasAnswer ? iso(answeredMs) : null,
      feedback_id: feedbackId,
      rating_hint: null,
    });
    if (!feedbackId) return;
    this.records.feedback.push({
      id: feedbackId,
      rating: stars,
      sentiment_label: REVIEW_SENTIMENTS[stars - 1]!,
      created_at: iso(answeredMs),
    });
  }

  private planNextVisit(client: Client, day: Day, outcome: string) {
    const stays = this.random() < (client.visits === 0 ? STAYS_AFTER_FIRST : STAYS_AFTER_LATER);
    const early = Math.floor(this.random() * 7) - 3;
    if (outcome === "completed") client.visits += 1;
    if (!stays) {
      client.goneSince = day.index;
      return;
    }
    this.comeBack(client, day.index + (outcome === "completed" ? client.daysBetween + early : 5));
  }

  private comeBack(client: Client, index: number) {
    client.goneSince = null;
    this.dueOn.set(index, [...(this.dueOn.get(index) ?? []), client]);
  }

  /** The owner writes to regulars who stopped coming, best clients first. Some come back. */
  private contactClients(day: Day) {
    const atMs = day.startMs + 10 * HOUR_MS;
    const gone = this.clients
      .filter(
        (c) =>
          c.goneSince !== null && c.contactedAt === 0 && day.index - c.goneSince > LONG_GONE_DAYS,
      )
      .sort((a, b) => b.visits - a.visits)
      .slice(5, 5 + CONTACTS_PER_DAY);
    for (const client of gone) {
      const comesBack = this.random() < COMES_BACK;
      const days = 2 + Math.floor(this.random() * 10);
      if (atMs > this.nowMs) continue;
      client.contactedAt = atMs;
      this.records.contacts.push({
        id: `contact-${this.records.contacts.length}`,
        booking_id: client.lastBookingId,
        contacted_on: day.date,
        created_at: iso(atMs),
      });
      if (comesBack) this.comeBack(client, day.index + days);
    }
  }

  private addExpenses(day: Day) {
    for (const { category, supplier, day: dayOfMonth, dollars } of MONTHLY_EXPENSES) {
      if (Number(day.date.slice(8)) !== dayOfMonth) continue;
      this.addExpense(day, category, supplier, dollars[yearOf(day.monthsOpen)] * 100);
    }
  }

  /**
   * On Saturdays, and on the last day of a month, so wages fall in the month they were earned.
   * The owner is the first barber and takes no wages.
   */
  private payWages(day: Day) {
    const isPayday = day.weekday === 6 || day.date === lastDayOf(monthOf(day.date));
    if (!isPayday || day.startMs + 17 * HOUR_MS > this.nowMs) return;
    for (const { id, name } of BARBERS.slice(1)) {
      const cents = Math.round(this.wages.get(id) ?? 0);
      this.wages.set(id, 0);
      if (cents > 0) this.addExpense(day, "wages", name, cents);
    }
  }

  private addExpense(day: Day, category: string, supplier: string, amount_cents: number) {
    this.records.expenses.push({
      id: `expense-${this.records.expenses.length}`,
      expense_date: day.date,
      category,
      supplier,
      note: null,
      amount_cents,
    });
  }
}

/** Every day from the first of the month three years back until the last one clients can book. */
function shopDays(now: Date): Day[] {
  const { timezone } = SAMPLE_SHOP;
  const today = toShopDate(now, timezone);
  const firstMonth = addMonths(monthOf(today), -HISTORY_MONTHS);
  const last = addDays(today, DAYS_AHEAD);
  const days: Day[] = [];
  for (let date = `${firstMonth}-01`; date <= last; date = addDays(date, 1)) {
    const [year, month] = date.split("-").map(Number) as [number, number];
    const [firstYear, first] = firstMonth.split("-").map(Number) as [number, number];
    days.push({
      index: days.length,
      date,
      // The clocks change at night, so noon has the offset of the whole working day.
      startMs: toInstant(date, "12:00", timezone).getTime() - 12 * HOUR_MS,
      weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
      month: month - 1,
      monthsOpen: (year - firstYear) * 12 + month - first,
      ahead: (Date.parse(date) - Date.parse(today)) / DAY_MS,
    });
  }
  return days;
}

export const sampleShop = (now: Date): SampleRecords => new Simulation(now).run();
