import { createFileRoute, Link } from "@tanstack/react-router";

import { AccountNav } from "@/components/account-nav";
import { LegalLinks } from "@/components/legal-page";
import { SiteBrand } from "@/components/site-brand";
import { YEARLY_SAVINGS, planPriceLabel } from "@/lib/pricing";
import { PROCESSING_FEE_LABEL } from "@/lib/processing-fee";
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

        <p className="text-center text-body-md text-on-surface-variant">
          Prices are before tax. A card is needed to start the trial. Your plan renews automatically
          until you turn off auto-renew. The processing fee is {PROCESSING_FEE_LABEL} for each
          payment taken through The Standing Chair.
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
