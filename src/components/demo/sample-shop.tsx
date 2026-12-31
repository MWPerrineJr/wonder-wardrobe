import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { AnalyticsScreen } from "@/components/analytics/analytics-screen";
import { BookingPanel } from "@/components/booking-panel";
import { ClientsPanel } from "@/components/clients-panel";
import { DailyTotals } from "@/components/daily-totals";
import {
  DEMO_PARTS,
  firstStepOf,
  partOf,
  TOUR_STEPS,
  type DemoScreen,
} from "@/components/demo/demo-parts";
import { GuidedTour } from "@/components/demo/guided-tour";
import { sampleShopData } from "@/components/demo/sample-shop-data";
import { Expenses } from "@/components/expenses";
import { MonthTotals } from "@/components/month-totals";
import { ShopAbout, ShopHero } from "@/components/shop-front";
import { SurveyForm } from "@/components/survey-form";
import { scrollToPart, useGuidedTour } from "@/hooks/use-guided-tour";
import { ShopDataContext } from "@/hooks/use-shop-data";
import { SAMPLE_SHOP } from "@/lib/demo-story";

/** The sample shop on the app's own screens. Loaded apart from the page, in the browser only. */
export default function SampleShop({ hasTour, part }: { hasTour: boolean; part: string }) {
  const shopData = useMemo(() => sampleShopData(new Date()), []);
  const tour = useGuidedTour(hasTour);
  const [timesStarted, setTimesStarted] = useState(0);
  const timesAgain = useTimesFollowedAgain(part);
  const [openedPart, setOpenedPart] = useState(DEMO_PARTS[0]!);
  const shownPart = tour.step === null ? openedPart : TOUR_STEPS[tour.step]!.part;

  const latestTour = useRef(tour);
  useEffect(() => {
    latestTour.current = tour;
  });
  // Only a link moves the page. Ending the tour leaves it where it is.
  useEffect(() => {
    const linked = partOf(part);
    if (!linked) return undefined;
    setOpenedPart(linked);
    if (latestTour.current.step === null) return scrollToPart(part);
    latestTour.current.goTo(firstStepOf(part));
    return undefined;
  }, [part, timesAgain]);

  /** From the first dates again, because with other dates some parts can be missing. */
  const startAgain = () => {
    setTimesStarted(timesStarted + 1);
    tour.start();
  };
  const end = () => {
    setOpenedPart(shownPart);
    tour.end();
  };

  return (
    <ShopDataContext value={shopData}>
      <div className="relative flex flex-col gap-6 [&_section]:scroll-mt-32">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline-md text-headline-md text-on-surface">{SAMPLE_SHOP.name}</h2>
          <button
            type="button"
            onClick={startAgain}
            className="rounded-lg border border-border-subtle bg-surface px-4 py-2 text-label-md text-on-surface hover:border-primary"
          >
            Take the tour
          </button>
        </div>
        <Screen
          key={`${shownPart.screen}-${timesStarted}`}
          name={shownPart.screen}
          shopData={shopData}
        />
        {tour.step !== null && (
          <GuidedTour key={`tour-${timesStarted}`} tour={{ ...tour, end, step: tour.step }} />
        )}
      </div>
    </ShopDataContext>
  );
}

/** A link to the part you're already at doesn't change the address, so its clicks are counted. */
function useTimesFollowedAgain(part: string): number {
  const [times, setTimes] = useState(0);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.<HTMLAnchorElement>("a[href*='#']");
      if (part && link?.hash === `#${part}`) setTimes((n) => n + 1);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [part]);
  return times;
}

function Screen({
  name,
  shopData,
}: {
  name: DemoScreen;
  shopData: ReturnType<typeof sampleShopData>;
}) {
  const { startAt, client } = shopData;
  const { id, name: shopName, slug, timezone } = SAMPLE_SHOP;
  switch (name) {
    case "analytics":
      return <AnalyticsScreen shop={SAMPLE_SHOP} />;
    case "sales":
      return (
        <OwnerScreen id="sales" title="Sales by day">
          <DailyTotals shopId={id} firstDate={startAt.date} />
        </OwnerScreen>
      );
    case "profit":
      return (
        <OwnerScreen id="profit" title="Profit and expenses">
          <MonthTotals shopId={id} firstMonth={startAt.month} />
          <Expenses shopId={id} firstMonth={startAt.month} />
        </OwnerScreen>
      );
    case "clients":
      return (
        <OwnerScreen id="clients" title="Clients">
          {/* The list scrolls in its own box, or the rest of the page would be out of reach. */}
          <div className="[&_section]:max-h-[70vh] [&_section]:overflow-y-auto">
            <ClientsPanel shopId={id} shopName={shopName} shopSlug={slug} timeZone={timezone} />
          </div>
        </OwnerScreen>
      );
    case "booking":
      return (
        <div id="booking" className="flex scroll-mt-32 flex-col gap-10">
          <ShopHero shop={SAMPLE_SHOP} title="h2" />
          <ShopAbout shop={SAMPLE_SHOP} />
          <BookingPanel ctx={client.bookingContext} slug={slug} actions={client.booking} />
        </div>
      );
    case "survey":
      return (
        <section
          id="survey"
          aria-label="Survey"
          className="glass-panel mx-auto flex w-full max-w-lg scroll-mt-32 flex-col gap-4 rounded-xl p-6 sm:p-8"
        >
          <SurveyForm invite={client.surveyInvite} title="h2" isSample send={sendNothing} />
        </section>
      );
  }
}

const sendNothing = async () => ({ promptGoogle: false, googleReviewUrl: null });

/** On the owner's dashboard these are tabs, so they have no title of their own. */
function OwnerScreen(props: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={props.id} className="flex scroll-mt-32 flex-col gap-6">
      <h2 className="font-headline-md text-headline-md text-on-surface">{props.title}</h2>
      {props.children}
    </div>
  );
}
