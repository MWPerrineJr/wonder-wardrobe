import { useEffect, useMemo, useRef, useState } from "react";

import { AnalyticsScreen } from "@/components/analytics/analytics-screen";
import { firstStepOf } from "@/components/demo/demo-parts";
import { GuidedTour } from "@/components/demo/guided-tour";
import { scrollToPart, useGuidedTour } from "@/hooks/use-guided-tour";
import { ShopDataContext, type ShopData } from "@/hooks/use-shop-data";
import { sampleAnswers } from "@/lib/demo-answers";
import { SAMPLE_SHOP } from "@/lib/demo-story";

/** Every answer is calculated here in the browser. Nothing goes to the server (R35). */
function sampleShopData(now: Date): ShopData {
  const answers = sampleAnswers(now);
  return {
    isSample: true,
    analytics: async (_shopId, period) => answers.analytics(period),
    fillWeek: async () => answers.fillWeek(),
    thisMonth: async () => answers.monthTotals(),
    clientReturn: async () => answers.clientReturn(),
    insights: async (_shopId, days) => answers.insights(days),
    refreshInsights: async (_shopId, days) => answers.insights(days),
    recordContact: async (_shopId, clientKey) => answers.recordContact(clientKey),
    undoContact: async (_shopId, contactId) => answers.undoContact(contactId),
  };
}

/** The sample shop on the app's own screens. Loaded apart from the page, in the browser only. */
export default function SampleShop({ hasTour, part }: { hasTour: boolean; part: string }) {
  const shopData = useMemo(() => sampleShopData(new Date()), []);
  const tour = useGuidedTour(hasTour);

  const [timesStarted, setTimesStarted] = useState(0);

  const latestTour = useRef(tour);
  useEffect(() => {
    latestTour.current = tour;
  });
  // Only a new address moves the page. Ending the tour leaves it where it is.
  useEffect(() => {
    const step = firstStepOf(part);
    if (step === -1) return undefined;
    if (latestTour.current.step === null) return scrollToPart(part);
    latestTour.current.goTo(step);
    return undefined;
  }, [part]);

  /** From the first dates again, because with other dates some parts can be missing. */
  const startAgain = () => {
    setTimesStarted(timesStarted + 1);
    tour.start();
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
        <AnalyticsScreen key={`screen-${timesStarted}`} shop={SAMPLE_SHOP} />
        {tour.step !== null && (
          <GuidedTour key={`tour-${timesStarted}`} tour={{ ...tour, step: tour.step }} />
        )}
      </div>
    </ShopDataContext>
  );
}
