import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { AccountNav } from "@/components/account-nav";
import { LegalLinks } from "@/components/legal-page";
import { SiteBrand } from "@/components/site-brand";
import { YEARLY_SAVINGS, barbersLabel, planPriceLabel } from "@/lib/pricing";
import { PROCESSING_FEE_TERMS } from "@/lib/processing-fee";
import { TRIAL_DAYS } from "@/lib/trial";

const TITLE = "Pricing — The Standing Chair";
const DESCRIPTION = `One price per barber, with everything included. Free for ${TRIAL_DAYS} days.`;

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PricingPage,
});

const MOST_BARBERS = 50;

const NOTES = [
  {
    title: "You pay for barbers taking bookings",
    body: "An owner who doesn't take bookings isn't counted. Every shop pays for at least one.",
  },
  {
    title: "Rent a chair?",
    body: "You run your own shop here, with your own clients and payments, and pay for yourself.",
  },
  {
    title: "Rent chairs out?",
    body: "Your renters pay their own way. Listing them on your page is free.",
  },
];

function PricingPage() {
  return (
    <div className="bg-background min-h-screen flex flex-col text-on-background font-body-md">
      <header className="w-full border-b border-border-subtle">
        <div className="flex justify-between items-center gap-4 px-margin-mobile md:px-margin-desktop h-16 max-w-container-max mx-auto w-full">
          <SiteBrand />
          <AccountNav />
        </div>
      </header>

      <main className="flex-grow w-full max-w-4xl mx-auto px-margin-mobile md:px-margin-desktop py-10 md:py-16 flex flex-col gap-10">
        <div className="text-center flex flex-col gap-3">
          <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface">
            One simple price
          </h1>
          <p className="text-body-lg text-on-surface-variant">
            Everything included, for every shop. Free for {TRIAL_DAYS} days.
          </p>
        </div>

        <section className="w-full max-w-md mx-auto bg-surface border-2 border-primary rounded-xl p-6 md:p-8 shadow-sm flex flex-col items-center text-center gap-6">
          <div>
            <p className="font-headline-md text-headline-md text-on-surface">
              {planPriceLabel("monthly", 1)} per barber
            </p>
            <p className="text-body-md text-on-surface-variant">
              Or {planPriceLabel("yearly", 1)} per barber, which saves {YEARLY_SAVINGS} a year
            </p>
          </div>
          <ShopTotal />
          <div className="flex flex-col items-center gap-4">
            <Link
              to="/onboarding/owner"
              className="bg-primary text-on-primary font-label-md text-label-md px-8 py-3 rounded-lg font-bold hover:opacity-90 transition-opacity"
            >
              Start your free trial
            </Link>
            <Link to="/demo" className="text-primary font-label-md text-label-md hover:underline">
              See the demo
            </Link>
          </div>
        </section>

        <ul className="grid md:grid-cols-3 gap-gutter">
          {NOTES.map(({ title, body }) => (
            <li key={title} className="bg-surface border border-border-subtle rounded-xl p-6">
              <h2 className="font-headline-md text-[20px] text-on-surface">{title}</h2>
              <p className="text-body-md text-on-surface-variant mt-2">{body}</p>
            </li>
          ))}
        </ul>

        <p className="text-center text-body-md text-on-surface-variant">
          Prices are before tax. A card is needed to start the trial. Your plan renews automatically
          until you turn off auto-renew. {PROCESSING_FEE_TERMS.title} {PROCESSING_FEE_TERMS.cost}
        </p>
      </main>

      <footer className="border-t border-border-subtle py-8">
        <nav className="flex flex-wrap justify-center gap-6 px-margin-mobile">
          <LegalLinks className="text-text-muted hover:text-primary transition-colors font-label-sm text-label-sm" />
        </nav>
      </footer>
    </div>
  );
}

const stepCls =
  "size-11 rounded-full border border-border-subtle text-on-surface text-headline-sm hover:border-primary disabled:opacity-40";

/** What a shop with a given number of barbers pays. */
function ShopTotal() {
  const [barbers, setBarbers] = useState(1);
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-body-md text-on-surface">How many barbers work for your shop?</p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label="One barber fewer"
          disabled={barbers === 1}
          onClick={() => setBarbers(barbers - 1)}
          className={stepCls}
        >
          −
        </button>
        <span className="font-headline-md text-headline-md text-on-surface min-w-10">
          {barbers}
        </span>
        <button
          type="button"
          aria-label="One barber more"
          disabled={barbers === MOST_BARBERS}
          onClick={() => setBarbers(barbers + 1)}
          className={stepCls}
        >
          +
        </button>
      </div>
      <p role="status" className="text-body-md text-on-surface">
        {barbersLabel(barbers)}: <strong>{planPriceLabel("monthly", barbers)}</strong> or{" "}
        {planPriceLabel("yearly", barbers)}
      </p>
    </div>
  );
}
