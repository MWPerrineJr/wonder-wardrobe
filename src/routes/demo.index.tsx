import { ClientOnly, createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { z } from "zod";

import { AccountNav } from "@/components/account-nav";
import { DemoSteps } from "@/components/demo-tour";
import { DEMO_PARTS } from "@/components/demo/demo-parts";
import { ShareEmbed } from "@/components/share-embed";
import { SiteBrand } from "@/components/site-brand";

const SampleShop = lazy(() => import("@/components/demo/sample-shop"));

const DESCRIPTION =
  "Look around a sample barbershop with three years of made-up data: sales, profit, clients, quiet hours, ratings, and the page clients book on.";

export const Route = createFileRoute("/demo/")({
  staticData: { sitemap: true },
  /** `?tour=off` is for showing the demo to someone. */
  validateSearch: z.object({ tour: z.literal("off").optional().catch(undefined) }),
  head: () => ({
    meta: [
      { title: "See the demo — The Standing Chair" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "See the demo — The Standing Chair" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center p-8 bg-background text-on-surface-variant">
      {(error as Error).message}
    </div>
  ),
  notFoundComponent: () => <div className="p-8 text-on-surface">Not found.</div>,
  component: DemoPage,
});

const LOADING = <p className="text-on-surface-variant">Opening the sample shop…</p>;

function DemoPage() {
  const { tour } = Route.useSearch();
  const part = useLocation({ select: ({ hash }) => hash });
  return (
    <div className="bg-background text-on-background font-body-md min-h-screen">
      <header className="border-b border-border-subtle bg-surface">
        <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
          <SiteBrand />
          <AccountNav />
        </div>
      </header>
      <DemoBar />

      <main className="max-w-container-max mx-auto p-margin-mobile md:p-margin-desktop flex flex-col gap-10">
        <div>
          <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Look around a busy barbershop
          </h1>
          <p className="text-body-md text-on-surface-variant mt-2 max-w-2xl">
            Three years at a made-up shop with one barber, on the screens you'd use for your own.
            The people and the numbers aren't real, and nothing you click is saved or sent.
          </p>
        </div>
        <ClientOnly fallback={LOADING}>
          <Suspense fallback={LOADING}>
            <SampleShop hasTour={tour !== "off"} part={part} />
          </Suspense>
        </ClientOnly>
        <DemoSteps />
        <ShareEmbed />
      </main>
    </div>
  );
}

/** Stays in view, so the label and the trial are always there. */
function DemoBar() {
  return (
    <div id="demo-bar" className="sticky top-0 z-40 border-b border-border-subtle bg-surface">
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="rounded-full border border-primary px-3 py-1 text-label-sm font-semibold text-primary">
          Sample data
        </span>
        <Link
          to="/onboarding/owner"
          className="ml-auto rounded-lg bg-primary px-4 py-2 text-label-md font-bold text-on-primary hover:bg-primary/90 md:order-last"
        >
          Start your free trial
        </Link>
        <nav
          aria-label="Demo"
          className="flex w-full gap-x-4 overflow-x-auto whitespace-nowrap text-label-md md:w-0 md:flex-1"
        >
          {DEMO_PARTS.map(({ id, label }) => (
            <Link
              key={id}
              to="/demo"
              search={true}
              hash={id}
              // The page scrolls to the part itself. The router would put it back where it was.
              resetScroll={false}
              className="py-1 text-on-surface-variant hover:text-primary"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
