import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { useAuth } from "@/hooks/use-auth";
import { addDays, formatShopTime, toShopDate, zoneName } from "@/lib/booking-time";
import { categoryLabel } from "@/lib/categories";
import { DEFAULT_CANCELLATION_POLICY, policySentences } from "@/lib/cancellation";
import { money } from "@/lib/money";
import { AddToCalendar } from "@/components/add-to-calendar";
import { SampleButton } from "@/components/demo/sample-button";
import type { CalendarEvent } from "@/lib/calendar";
import {
  createBooking,
  getAvailableSlots,
  amountDueCents,
  type BookingContext,
  type CreateBookingResult,
  type SavedBooking,
} from "@/lib/booking.functions";

function label12h(time: string) {
  const [hh, mm] = time.split(":").map(Number);
  const h = hh ?? 0;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mm ?? 0).padStart(2, "0")} ${suffix}`;
}

const BOOKINGS_BUTTON = "bg-primary text-on-primary px-4 py-2 rounded font-bold text-label-md";
const OUTLINE_BUTTON =
  "border border-border-subtle text-on-surface px-4 py-2 rounded text-label-md";
const inputClass =
  "w-full bg-surface-container border border-border-subtle rounded p-3 text-on-surface focus:border-primary focus:outline-none font-body-md text-body-md";

/** Where the open times come from and what booking does. The demo has its own, which keep nothing. */
export type BookingActions = {
  isSample: boolean;
  /** The day it opens on. Without one, tomorrow. */
  firstDate?: string;
  getSlots: (request: {
    data: { shopId: string; serviceId: string; providerId: string | null; date: string };
  }) => Promise<{ slots: string[]; closed: boolean }>;
  book: (request: {
    data: {
      shopId: string;
      serviceId: string;
      providerId: string | null;
      date: string;
      time: string;
      customerName: string;
      customerPhone: string;
      notes: string | null;
      returnUrl: "/account";
    };
  }) => Promise<CreateBookingResult>;
};

const SERVER_ACTIONS: BookingActions = {
  isSample: false,
  getSlots: getAvailableSlots,
  book: createBooking,
};

export function BookingPanel({
  ctx,
  slug,
  actions = SERVER_ACTIONS,
}: {
  ctx: BookingContext;
  slug: string;
  actions?: BookingActions;
}) {
  const { user, loading } = useAuth();
  const { isSample } = actions;
  const canBook = isSample || !!user;
  const { timeZone } = ctx.shop;
  // Computed once, after mount, so the server-rendered markup and the browser agree
  // even when a request straddles midnight at the shop.
  const [minDate, setMinDate] = useState<string | undefined>(undefined);
  useEffect(() => {
    setMinDate(toShopDate(new Date(), timeZone));
  }, [timeZone]);

  const [providerId, setProviderId] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<string | null>(ctx.services[0]?.id ?? null);
  const [date, setDate] = useState<string>(
    () => actions.firstDate ?? addDays(toShopDate(new Date(), timeZone), 1),
  );
  const [time, setTime] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState<SavedBooking | null>(null);
  // It's much shorter than the form it replaces, so it would be above what's on the screen.
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmed) confirmation.current?.scrollIntoView({ block: "center" });
  }, [confirmed]);

  const service = ctx.services.find((s) => s.id === serviceId) ?? null;

  useEffect(() => {
    setTime(null);
  }, [providerId, serviceId, date]);

  const slotsQuery = useQuery({
    queryKey: ["slots", ctx.shop.id, serviceId, providerId, date],
    enabled: canBook && !!serviceId,
    queryFn: () =>
      actions.getSlots({
        data: {
          shopId: ctx.shop.id,
          serviceId: serviceId!,
          providerId,
          date,
        },
      }),
  });

  const mutation = useMutation({
    mutationFn: () =>
      actions.book({
        data: {
          shopId: ctx.shop.id,
          serviceId: serviceId!,
          providerId,
          date,
          time: time!,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          notes: notes.trim() || null,
          returnUrl: "/account",
        },
      }),
    onSuccess: (result) => {
      // Prepay shops send the client to secure checkout before we celebrate.
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
        return;
      }
      // Success is only shown after the database returns the saved row.
      setConfirmed(result.booking);
      setTime(null);
      slotsQuery.refetch();
      if (isSample) toast("This is a demo, so nothing was booked or charged.");
      else toast.success("Appointment confirmed.");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save booking");
      // The time may have just gone, so show what is open now.
      slotsQuery.refetch();
    },
  });

  const dueCents = service
    ? amountDueCents(service.price_cents, ctx.prepay.mode, ctx.prepay.depositPercent)
    : 0;
  const prepayActive = ctx.prepay.enabled && dueCents > 0;

  const nameValid = customerName.trim().length >= 2;
  const phoneValid = /^[+()\d\s.-]{7,30}$/.test(customerPhone.trim());
  const canSubmit =
    canBook && !!serviceId && !!time && nameValid && phoneValid && !mutation.isPending;

  if (confirmed) {
    const policy = ctx.cancellation ?? DEFAULT_CANCELLATION_POLICY;
    const calendarEvent: CalendarEvent = {
      title: `${confirmed.service?.name ?? "Appointment"} — ${confirmed.shop?.name ?? ctx.shop.name}`,
      startsAt: confirmed.starts_at,
      endsAt: confirmed.ends_at,
      location: ctx.shop.address ?? null,
      uid: confirmed.id,
      description: [
        confirmed.provider?.display_name ? `With ${confirmed.provider.display_name}` : null,
        ...policySentences(policy),
      ]
        .filter(Boolean)
        .join("\n"),
      url:
        typeof window !== "undefined"
          ? `${window.location.origin}/shop/${confirmed.shop?.slug ?? slug}`
          : null,
    };
    return (
      <div ref={confirmation} className="glass-panel rounded-xl p-6 md:p-8 flex flex-col gap-4">
        <h2 className="font-headline-md text-headline-md text-primary">Booking confirmed</h2>
        <p className="text-on-surface text-body-md">
          {confirmed.service?.name} at {confirmed.shop?.name}
        </p>
        <p className="text-on-surface-variant text-body-md">
          {formatShopTime(confirmed.starts_at, timeZone, {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short",
          })}{" "}
          • {confirmed.service?.duration_minutes} mins
        </p>
        <p className="text-on-surface-variant text-body-md">
          {confirmed.provider?.display_name ?? "No provider preference"} •{" "}
          {money(confirmed.price_cents)} • {confirmed.status}
        </p>
        {isSample && (
          <p className="text-on-surface text-body-md">
            This is a demo, so nothing was booked or charged.
          </p>
        )}
        <div className="flex flex-wrap gap-3 mt-2">
          {isSample ? (
            <>
              <SampleButton opens="the client's bookings" className={BOOKINGS_BUTTON}>
                View my bookings
              </SampleButton>
              <SampleButton opens="the client's own calendar" className={OUTLINE_BUTTON}>
                Add to calendar
              </SampleButton>
            </>
          ) : (
            <>
              <Link to="/account" className={BOOKINGS_BUTTON}>
                View my bookings
              </Link>
              <AddToCalendar event={calendarEvent} />
            </>
          )}
          <button type="button" onClick={() => setConfirmed(null)} className={OUTLINE_BUTTON}>
            Book another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {/* Step 1: provider */}
      <section data-step="provider" className="glass-panel rounded-xl p-6 md:p-8">
        <h2 className="font-headline-md text-headline-md text-on-surface mb-6">
          1. Select provider
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setProviderId(null)}
            className={`flex flex-col items-center gap-3 p-4 rounded-lg border bg-surface-container transition-all ${
              providerId === null ? "border-primary" : "border-border-subtle hover:border-primary"
            }`}
          >
            <span className="material-symbols-outlined text-[32px] text-on-surface-variant">
              group
            </span>
            <span className="font-label-md text-label-md text-on-surface">No preference</span>
          </button>
          {ctx.providers.map((provider) => (
            <button
              key={provider.id}
              type="button"
              onClick={() => setProviderId(provider.id)}
              className={`flex flex-col items-center gap-3 p-4 rounded-lg border bg-surface-container transition-all ${
                providerId === provider.id
                  ? "border-primary"
                  : "border-border-subtle hover:border-primary"
              }`}
            >
              <div className="w-16 h-16 rounded-full overflow-hidden bg-surface-container-high flex items-center justify-center text-primary">
                {provider.avatar_url ? (
                  <img
                    src={provider.avatar_url}
                    alt={provider.display_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  provider.display_name.charAt(0)
                )}
              </div>
              <span className="font-label-md text-label-md text-on-surface">
                {provider.display_name}
              </span>
            </button>
          ))}
        </div>
        {ctx.providers.length === 0 && (
          <p className="mt-4 text-on-surface-variant text-body-md">
            This shop hasn't added providers yet — book with no preference.
          </p>
        )}
      </section>

      {/* Step 2: service */}
      <section data-step="service" className="glass-panel rounded-xl p-6 md:p-8">
        <h2 className="font-headline-md text-headline-md text-on-surface mb-6">
          2. Choose a service
        </h2>
        <div className="flex flex-col gap-2">
          {ctx.services.length === 0 ? (
            <div className="p-4 rounded-lg bg-surface-container border border-border-subtle text-on-surface-variant text-body-md">
              This shop hasn't added any services yet.
            </div>
          ) : (
            ctx.services.map((svc) => (
              <button
                key={svc.id}
                type="button"
                onClick={() => setServiceId(svc.id)}
                className={`flex items-center justify-between text-left p-4 rounded-lg bg-surface-container border transition-all ${
                  serviceId === svc.id
                    ? "border-primary"
                    : "border-border-subtle hover:border-primary/50"
                }`}
              >
                <span className="flex flex-col gap-1">
                  <span className="font-label-md text-label-md text-on-surface">{svc.name}</span>
                  <span className="font-body-md text-body-md text-on-surface-variant text-sm">
                    {svc.duration_minutes} mins
                    {svc.category ? ` • ${categoryLabel(svc.category)}` : ""}
                    {svc.description ? ` • ${svc.description}` : ""}
                  </span>
                </span>

                <span
                  className={`font-headline-md text-headline-md ${serviceId === svc.id ? "text-primary" : "text-on-surface"}`}
                >
                  {money(svc.price_cents)}
                </span>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Step 3: date & time */}
      <section data-step="time" className="glass-panel rounded-xl p-6 md:p-8 flex flex-col gap-6">
        <h2 className="font-headline-md text-headline-md text-on-surface">3. Date &amp; time</h2>
        <div>
          <label className="font-label-md text-label-md text-on-surface-variant block mb-1">
            Date
          </label>
          <input
            type="date"
            required
            // Locked until the page is interactive: a date picked earlier would show here
            // but not be saved, booking the default day instead.
            disabled={minDate === undefined}
            min={minDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
          />
          <p className="mt-1 text-label-sm text-on-surface-variant">
            Times are on the shop's clock ({zoneName(timeZone)}).
          </p>
        </div>
        {!canBook ? (
          <p className="text-on-surface-variant text-body-md">
            {loading ? "Checking your session…" : "Sign in to see live availability and book."}
          </p>
        ) : !serviceId ? (
          <p className="text-on-surface-variant text-body-md">
            Choose a service to see open slots.
          </p>
        ) : slotsQuery.isPending ? (
          <p className="text-on-surface-variant text-body-md">Loading available times…</p>
        ) : slotsQuery.data?.closed ? (
          <p className="text-on-surface-variant text-body-md">The shop is closed on this day.</p>
        ) : (slotsQuery.data?.slots.length ?? 0) === 0 ? (
          <p className="text-on-surface-variant text-body-md">No open slots left on this day.</p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {slotsQuery.data!.slots.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTime(t)}
                className={`p-2 border rounded font-body-md text-body-md transition-colors ${
                  time === t
                    ? "border-primary text-primary font-bold bg-surface"
                    : "border-border-subtle bg-surface-container text-on-surface hover:border-primary"
                }`}
              >
                {label12h(t)}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Step 4: details + confirm */}
      <section
        data-step="details"
        className="glass-panel rounded-xl p-6 md:p-8 flex flex-col gap-4"
      >
        <h2 className="font-headline-md text-headline-md text-on-surface">4. Your details</h2>
        {!canBook ? (
          <div className="flex flex-col gap-3">
            <p className="text-on-surface-variant text-body-md">
              Sign in to book this appointment.
            </p>
            <Link
              to="/auth"
              search={{ next: `/shop/${slug}`, mode: undefined }}
              className="bg-primary text-on-primary px-4 py-3 rounded font-bold text-label-md text-center"
            >
              Sign in to book
            </Link>
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (canSubmit) mutation.mutate();
            }}
          >
            <div>
              <label className="font-label-md text-label-md text-on-surface-variant block mb-1">
                Full name *
              </label>
              <input
                required
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="John Doe"
                className={inputClass}
              />
            </div>
            <div>
              <label className="font-label-md text-label-md text-on-surface-variant block mb-1">
                Phone number *
              </label>
              <input
                required
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="(555) 000-0000"
                className={inputClass}
              />
            </div>
            <div>
              <label className="font-label-md text-label-md text-on-surface-variant block mb-1">
                Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything your provider should know?"
                className={inputClass}
              />
            </div>

            <div className="border-t border-border-subtle pt-4 flex flex-col gap-2">
              <div className="flex justify-between text-body-md text-on-surface">
                <span>{service ? service.name : "No service selected"}</span>
                <span className="text-primary font-bold">
                  {service ? money(service.price_cents) : "—"}
                </span>
              </div>
              <div className="text-on-surface-variant text-body-md">
                {time
                  ? `${new Date(`${date}T${time}`).toLocaleDateString()} at ${label12h(time)}${
                      service ? ` (${service.duration_minutes}m)` : ""
                    }`
                  : "Pick a time slot"}
              </div>
              {prepayActive && (
                <div className="flex justify-between text-body-md text-on-surface">
                  <span>
                    {ctx.prepay.mode === "deposit"
                      ? `Deposit due now (${ctx.prepay.depositPercent}%)`
                      : "Due now"}
                  </span>
                  <span className="font-bold">{money(dueCents)}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full bg-primary text-on-primary font-headline-md text-headline-md py-4 rounded-lg font-bold hover:bg-primary/90 transition-all disabled:opacity-50"
            >
              {mutation.isPending
                ? "Saving…"
                : prepayActive
                  ? `Pay ${money(dueCents)} & book`
                  : "Confirm booking"}
            </button>
            <p className="font-label-sm text-label-sm text-center text-on-surface-variant">
              {isSample && "This is a demo: nothing is booked or charged. A real client reads: "}
              {prepayActive
                ? "You'll be taken to secure checkout to pay this shop. By booking, you agree to our cancellation policy."
                : "By booking, you agree to our cancellation policy."}
            </p>
            <div className="border border-border-subtle rounded-lg p-3 flex flex-col gap-1">
              <span className="font-label-md text-label-md text-on-surface">
                Cancellation policy
              </span>
              {policySentences(ctx.cancellation ?? DEFAULT_CANCELLATION_POLICY).map((line) => (
                <span key={line} className="font-label-sm text-label-sm text-on-surface-variant">
                  {line}
                </span>
              ))}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
