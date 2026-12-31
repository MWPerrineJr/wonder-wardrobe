/** What a client of the sample shop is shown: its page, the open times and the survey (spec R35). */
import { amountDueCents } from "./booking-money.ts";
import { SLOT_HOLDING_STATUSES } from "./booking-hold.ts";
import { addDays, toInstant } from "./booking-time.ts";
import type { BookingContext, CreateBookingResult } from "./booking.functions.ts";
import { DEFAULT_CANCELLATION_POLICY } from "./cancellation.ts";
import type { SampleRecords } from "./demo-shop.ts";
import { DEPOSIT_PERCENT, HOURS, SAMPLE_SHOP, SERVICES } from "./demo-story.ts";
import { freeSlotTimes, toMinutes } from "./slot-grid.ts";
import type { SurveyInviteView } from "./survey.functions.ts";

const ZONE = SAMPLE_SHOP.timezone;
const THIS_YEAR = 2;
const LOOK_AHEAD_DAYS = 14;

type Choice = { serviceId: string; providerId: string | null; date: string };

const SHOP_PAGE: Omit<BookingContext, "providers"> = {
  shop: {
    id: SAMPLE_SHOP.id,
    slug: SAMPLE_SHOP.slug,
    name: SAMPLE_SHOP.name,
    address: SAMPLE_SHOP.address,
    timeZone: ZONE,
  },
  services: SERVICES.map(({ id, name, minutes, dollars }) => ({
    id,
    name,
    description: null,
    duration_minutes: minutes,
    price_cents: dollars[THIS_YEAR] * 100,
    category: "hair_barber",
  })).sort((a, b) => a.price_cents - b.price_cents),
  hours: HOURS,
  prepay: { mode: "deposit", depositPercent: DEPOSIT_PERCENT, enabled: true },
  cancellation: DEFAULT_CANCELLATION_POLICY,
};

export const bookingContext = ({ providers }: SampleRecords): BookingContext => ({
  ...SHOP_PAGE,
  providers: providers
    .map(({ id, display_name }) => ({ id, display_name, avatar_url: null, specialties: [] }))
    .sort((a, b) => a.display_name.localeCompare(b.display_name)),
});

const serviceOf = (serviceId: string) => SHOP_PAGE.services.find(({ id }) => id === serviceId)!;

/** As `computeSlots` finds them for a real shop. */
export function openSlots(records: SampleRecords, choice: Choice, now: Date) {
  const weekday = new Date(`${choice.date}T00:00:00Z`).getUTCDay();
  const hours = HOURS[weekday]!;
  if (hours.is_closed) return { slots: [], closed: true };
  const slots = freeSlotTimes({
    date: choice.date,
    timeZone: ZONE,
    openMinutes: toMinutes(hours.open_time),
    closeMinutes: toMinutes(hours.close_time),
    durationMinutes: serviceOf(choice.serviceId).duration_minutes,
    nowMs: now.getTime(),
    occupying: records.bookings
      .filter(({ status }) => (SLOT_HOLDING_STATUSES as readonly string[]).includes(status))
      .map((b) => ({
        providerId: b.provider_id,
        start: Date.parse(b.starts_at),
        end: Date.parse(b.ends_at),
        status: b.status,
        holdExpiresAt: null,
      })),
    activeProviderCount: records.providers.length,
    providerId: choice.providerId,
  });
  return { slots, closed: false };
}

/** The booking page opens on it, so a visitor sees times and not "closed". */
export function firstBookingDate(records: SampleRecords, today: string, now: Date): string {
  const serviceId = SHOP_PAGE.services[0]!.id;
  const days = Array.from({ length: LOOK_AHEAD_DAYS }, (_, i) => addDays(today, i + 1));
  const hasTimes = (date: string) =>
    openSlots(records, { serviceId, providerId: null, date }, now).slots.length > 0;
  return days.find(hasTimes) ?? days[0]!;
}

/** The confirmation a real client would get. Nothing is kept, and there's nothing to pay. */
export function book(
  { providers }: SampleRecords,
  choice: Choice & {
    time: string;
    customerName: string;
    customerPhone: string;
    notes?: string | null;
  },
): CreateBookingResult {
  const { id, name, duration_minutes, price_cents } = serviceOf(choice.serviceId);
  const start = toInstant(choice.date, choice.time, ZONE);
  const provider = providers.find((p) => p.id === choice.providerId);
  return {
    booking: {
      id: "sample-booking",
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + duration_minutes * 60_000).toISOString(),
      status: "confirmed",
      price_cents,
      customer_name: choice.customerName,
      customer_phone: choice.customerPhone,
      notes: choice.notes ?? null,
      service: { id, name, duration_minutes },
      provider: provider ? { id: provider.id, display_name: provider.display_name } : null,
      shop: { id: SAMPLE_SHOP.id, name: SAMPLE_SHOP.name, slug: SAMPLE_SHOP.slug },
    },
    checkoutUrl: null,
    amountDueCents: amountDueCents(price_cents, "deposit", DEPOSIT_PERCENT),
  };
}

/** For the last client who was sent one. */
export function surveyInvite({ invites, bookings, providers }: SampleRecords): SurveyInviteView {
  const last = invites.at(-1);
  const booking = bookings.find(({ id }) => last?.id === `invite-${id}`);
  return {
    status: "ok",
    shopName: SAMPLE_SHOP.name,
    customerName: booking?.customer_name ?? null,
    providerName: providers.find(({ id }) => id === booking?.provider_id)?.display_name ?? null,
    ratingHint: null,
  };
}
