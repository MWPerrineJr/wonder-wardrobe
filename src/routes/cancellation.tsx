import { createFileRoute, Link } from "@tanstack/react-router";

import { LegalContact, LegalPage, LegalSection } from "@/components/legal-page";
import {
  LEGAL_ENTITY,
  NOTICE_OF_CHANGES_DAYS,
  PRODUCT_NAME,
  SHOP_DELETION_GRACE_DAYS,
} from "@/lib/legal";
import { TRIAL_DAYS } from "@/lib/trial";

const TITLE = `Cancellation Policy — ${PRODUCT_NAME}`;
const DESCRIPTION = `How ${PRODUCT_NAME} subscriptions renew, how to turn off auto-renew, and what happens when a term ends.`;

export const Route = createFileRoute("/cancellation")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: CancellationPage,
});

function CancellationPage() {
  return (
    <LegalPage
      title="Cancellation Policy"
      summary={
        <ul className="list-disc pl-6 flex flex-col gap-1">
          <li>
            Subscriptions renew automatically every month or year until you turn off auto-renew.
          </li>
          <li>
            Turn off auto-renew any time in Billing, and you won't be charged for another term.
          </li>
          <li>
            <strong>We don't refund payments</strong>, including for the unused part of a term.
          </li>
          <li>
            When a term ends without renewing, your shop goes offline immediately. Its data is
            deleted {SHOP_DELETION_GRACE_DAYS} days later.
          </li>
        </ul>
      }
    >
      <LegalSection title="1. How renewal works">
        <p>
          A {PRODUCT_NAME} subscription is billed in advance for a monthly or yearly term. At the
          end of each term it renews automatically for another term of the same length, at the price
          then in effect, and charges the payment method on file. Your Billing page shows whether
          auto-renew is on, your price and the date of your next charge. We'll give you at least{" "}
          {NOTICE_OF_CHANGES_DAYS} days' notice by email before a price increase applies to you.
        </p>
      </LegalSection>

      <LegalSection title="2. Turning off auto-renew">
        <p>
          You can turn off auto-renew at any time, online, with no need to call or write to us: go
          to Billing in your owner dashboard and switch <strong>Auto-renew</strong> off, or use
          Manage billing. You won't be charged for another term, and your shop keeps working until
          the end of the term you've already paid for. You can turn auto-renew back on at any time
          before that term ends.
        </p>
      </LegalSection>

      <LegalSection title="3. No refunds">
        <p>
          Payments are non-refundable. We don't give refunds or credits for the unused part of a
          term or for unused features, whether you turn off auto-renew, delete your account or stop
          using the Service. The exceptions are a barber who stops taking bookings part-way through
          a term, whose unused days are credited to your next bill (never paid out), where the law
          requires a refund, and where we stop offering the Service as described in the{" "}
          <Link to="/terms" className="text-primary underline">
            Terms of Service
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="4. Free trial">
        <p>
          New shops get a free trial of {TRIAL_DAYS} days from the day the shop is created. You add
          a payment method to start the trial, but you aren't charged during it, and we'll email you
          before it ends. If you turn off auto-renew before the trial ends, you're never charged,
          and the shop goes offline when the trial ends. Otherwise your first paid term starts when
          the trial ends.
        </p>
      </LegalSection>

      <LegalSection title="5. When a term ends without renewing">
        <p>
          <strong>Right away</strong>, as soon as the last paid term (or the trial) ends:
        </p>
        <ul>
          <li>your public shop page and booking link go offline;</li>
          <li>customers can no longer book with you, and booking, surveys and analytics stop;</li>
          <li>
            you can no longer use your shop's dashboard, except to subscribe again, download your
            sales and expense records, or delete the shop.
          </li>
        </ul>
        <p>
          <strong>{SHOP_DELETION_GRACE_DAYS} days later</strong>, the shop and everything in it are
          permanently deleted: services, hours, providers, bookings, sales, expenses, customer
          feedback and reports. We'll email you before this happens. If you subscribe again before
          then, your shop comes back as it was. After deletion it can't be recovered.
        </p>
        <p>
          You're responsible for telling customers with upcoming appointments and for any refunds
          you owe them, so please do that before your term ends.
        </p>
      </LegalSection>

      <LegalSection title="6. Failed payments">
        <p>
          If a renewal payment fails, we'll email you and retry it over the following days. Your
          shop stays live while we retry. If every retry fails, the subscription ends and section 5
          applies from that day.
        </p>
      </LegalSection>

      <LegalSection title="7. Deleting your account">
        <p>
          Deleting your owner account ends your subscription immediately, without a refund, and
          permanently deletes your shop and its data right away rather than after{" "}
          {SHOP_DELETION_GRACE_DAYS} days. Download your sales and expense records first if you need
          them.
        </p>
      </LegalSection>

      <LegalSection title="8. Booking cancellations">
        <p>
          This policy covers subscriptions that shops pay {LEGAL_ENTITY}. Cancelling or changing an
          appointment you booked with a shop, and any refund of what you paid the shop, are governed
          by that shop's own policy.
        </p>
      </LegalSection>

      <LegalSection title="9. Contact">
        <p>
          Questions about your subscription? <LegalContact />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
