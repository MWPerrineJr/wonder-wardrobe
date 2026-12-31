import { createFileRoute, Link } from "@tanstack/react-router";

import { LegalContact, LegalPage, LegalSection } from "@/components/legal-page";
import {
  ARBITRATION_OPT_OUT_DAYS,
  GOVERNING_STATE,
  LEGAL_EMAIL,
  LEGAL_ENTITY,
  NOTICE_OF_CHANGES_DAYS,
  PRODUCT_NAME,
} from "@/lib/legal";
import { PROCESSING_FEE_LABEL } from "@/lib/processing-fee";
import { TRIAL_DAYS } from "@/lib/trial";

const TITLE = `Terms of Service — ${PRODUCT_NAME}`;
const DESCRIPTION = `The terms that apply when you book, review or run a shop on ${PRODUCT_NAME}.`;

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      summary={
        <p>
          These terms are a contract between you and {LEGAL_ENTITY}, the company that runs{" "}
          {PRODUCT_NAME}. Shops pay a subscription that renews automatically until auto-renew is
          turned off, and payments are not refunded. Shops, not {PRODUCT_NAME}, provide the services
          you book. <strong>Disputes go to individual arbitration, not class actions</strong> (see
          section 15), unless you opt out within {ARBITRATION_OPT_OUT_DAYS} days.
        </p>
      }
    >
      <LegalSection title="1. Agreeing to these terms">
        <p>
          {PRODUCT_NAME} (the "Service") is operated by {LEGAL_ENTITY} ("we", "us"). By creating an
          account, booking an appointment, leaving feedback or otherwise using the Service, you
          agree to these Terms, our{" "}
          <Link to="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>{" "}
          and our{" "}
          <Link to="/cancellation" className="text-primary underline">
            Cancellation Policy
          </Link>
          , which are part of these Terms. If you don't agree, don't use the Service.
        </p>
      </LegalSection>

      <LegalSection title="2. Who can use the Service">
        <p>
          You must be at least 18 years old, or the age of majority where you live, to create an
          account. You agree to give accurate information and keep it up to date, to keep your
          password private, and to tell us right away at {LEGAL_EMAIL} if you think someone else has
          used your account. You are responsible for activity on your account.
        </p>
      </LegalSection>

      <LegalSection title="3. Kinds of accounts">
        <ul>
          <li>
            <strong>Customers</strong> find shops, book appointments, pay shops where a shop takes
            prepayment, and leave feedback.
          </li>
          <li>
            <strong>Shop owners</strong> list a business, its services, hours and providers, take
            bookings, and use the paid features described in section 5. If you create a shop for a
            business, you confirm you are authorized to act for it, and "you" includes that
            business.
          </li>
          <li>
            <strong>Providers</strong> are staff a shop owner adds. The owner is responsible for
            their providers' use of the Service.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Bookings and payments between customers and shops">
        <p>
          {PRODUCT_NAME} is a platform that connects customers with independent shops. We are not a
          party to the service a shop provides, and we don't employ or supervise shops or their
          providers. Each shop sets its own prices, deposits, and rules for cancellations, no-shows
          and refunds, and is responsible for the quality and safety of its services and for holding
          any licenses its work requires.
        </p>
        <p>
          When a shop takes payment through the Service, the payment is processed by Stripe and paid
          to the shop under Stripe's terms. That includes paying on your own phone at the shop,
          which needs no account; any tip is your choice. Questions about a charge for a service,
          including refunds, go to the shop first. Shops must honor refunds they owe their
          customers, including for appointments affected when a shop leaves the Service.
        </p>
        <p>
          <strong>Processing fee for shops.</strong> A processing fee of {PROCESSING_FEE_LABEL} of
          each payment taken through the Service, including any tip, is deducted from the shop's
          payout. It is not added to what the customer pays. The fee isn't returned to the shop when
          a payment is refunded, including when the customer cancels under the shop's cancellation
          policy, unless we refund it because the appointment time was no longer available or a
          payment at the shop couldn't be saved as a sale. A shop must accept the fee in the app
          before it can take payments through the Service. Shops may use their own payment methods
          instead, and we charge no processing fee on those.
        </p>
        <p>
          If a customer disputes a payment with their bank, the shop is responsible for the disputed
          amount and any dispute fee.
        </p>
      </LegalSection>

      <LegalSection title="5. Subscriptions for shop owners">
        <ul>
          <li>
            A shop's public page, booking link and booking tool, along with surveys, AI feedback
            analysis and analytics, are available only during a free trial or an active paid
            subscription. Current prices are shown in the app before you subscribe.
          </li>
          <li>
            The price is for each barber or other provider taking bookings at your shop, with a
            minimum of one. When you add one, we show you the new total first, and you pay for the
            rest of the term: on your next bill with a monthly plan, or straight away with a yearly
            plan. When one stops taking bookings, the unused days are credited to your next bill. If
            your bill and your team ever differ, we correct the bill to match your team. Independent
            professionals who rent a chair from you have their own shop and subscription.
          </li>
          <li>
            New shops get a free trial of {TRIAL_DAYS} days from the day the shop is created.
            Starting the trial requires a payment method. If auto-renew is still on when the trial
            ends, your first paid term starts and you are charged.
          </li>
          <li>
            <strong>
              Subscriptions renew automatically at the end of each monthly or yearly term, at the
              price then in effect, until you turn off auto-renew.
            </strong>{" "}
            The app shows whether auto-renew is on and when your next charge is due. You can turn it
            off at any time in Billing.
          </li>
          <li>
            <strong>Payments are non-refundable</strong>, including for partly used terms, apart
            from the credit described above. What happens when a term ends without renewing is set
            out in the{" "}
            <Link to="/cancellation" className="text-primary underline">
              Cancellation Policy
            </Link>
            : the shop goes offline immediately and its data is deleted after a short waiting
            period.
          </li>
          <li>
            Prices don't include taxes, which are added where required. We'll give you at least{" "}
            {NOTICE_OF_CHANGES_DAYS} days' notice by email before a price increase takes effect on
            your subscription, so you can turn off auto-renew first.
          </li>
          <li>
            If a payment fails, we retry it for a period and your shop stays live while we do. If
            every retry fails, the subscription ends as if auto-renew had been turned off.
          </li>
          <li>
            Shops given complimentary lifetime access keep the paid features without charge for as
            long as we offer that program to them.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Surveys, reviews and AI features">
        <ul>
          <li>
            The Service can email a shop's customers after a visit to ask for feedback, on the
            shop's behalf. Shop owners confirm they have the right to contact those customers.
          </li>
          <li>
            Feedback is analyzed by automated systems, including AI models, to summarize it, measure
            sentiment, suggest replies and spot fake or abusive reviews. These results can be wrong.
            Review them before acting, and you are responsible for any reply you send.
          </li>
          <li>
            Feedback that looks fake or abusive may be held back from scores and reports, or have
            its text hidden. Shop owners can review those decisions and restore feedback.
          </li>
          <li>
            Shop owners must not post or buy fake reviews, offer anything in exchange for positive
            reviews, ask only satisfied customers to review them, or suppress honest negative
            reviews. The Service invites every customer the same way, whatever their rating.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="7. Your content">
        <p>
          You keep ownership of what you add to the Service, such as shop details, photos, services
          and feedback ("Your Content"). You give us a non-exclusive, worldwide, royalty-free
          license to host, copy, display, adapt and process Your Content to run, improve and promote
          the Service, for as long as it stays on the Service and for a reasonable time after it is
          deleted while it clears from our systems. Feedback you leave about a shop is shared with
          that shop. You confirm you have the rights needed to share Your Content, and we may remove
          content that breaks these Terms.
        </p>
      </LegalSection>

      <LegalSection title="8. Acceptable use">
        <p>You agree not to:</p>
        <ul>
          <li>
            break any law or anyone else's rights, including privacy and intellectual property
            rights;
          </li>
          <li>
            post false, misleading, harassing, threatening, hateful or sexually explicit content;
          </li>
          <li>make bookings you don't intend to keep, or impersonate someone else;</li>
          <li>
            send spam or use customer contact details for anything other than serving that customer;
          </li>
          <li>
            scrape the Service, probe or break its security, overload it, or reverse-engineer it
            except as the law allows;
          </li>
          <li>upload malware, or try to reach data or accounts that aren't yours.</li>
        </ul>
      </LegalSection>

      <LegalSection title="9. Services from other companies">
        <p>
          Parts of the Service rely on other companies, such as Stripe for payments, Google for
          calendar sync, maps and sign-in, Apple for sign-in, and AI assistants a shop owner chooses
          to connect. Your use of those services is also governed by their terms, and we aren't
          responsible for them. A shop owner who connects an outside app or AI assistant to their
          shop authorizes it to read and act on that shop's data.
        </p>
      </LegalSection>

      <LegalSection title="10. Our property">
        <p>
          The Service, its software, design and the {PRODUCT_NAME} name and logo belong to{" "}
          {LEGAL_ENTITY}. We give you a limited, personal, non-transferable right to use the Service
          under these Terms. If you send us ideas or suggestions, we may use them without paying
          you.
        </p>
      </LegalSection>

      <LegalSection title="11. Deleting your account, suspension and termination">
        <p>
          You can delete your account at any time from your account page. Deleting an owner account
          cancels any subscription immediately without a refund and permanently deletes the shop and
          its data, as described in the{" "}
          <Link to="/privacy" className="text-primary underline">
            Privacy Policy
          </Link>
          .
        </p>
        <p>
          We may suspend or close an account that breaks these Terms, puts others at risk or exposes
          us to legal liability. Where reasonable, we'll tell you why and give you a chance to fix
          the problem first. We may also stop offering the Service, with at least{" "}
          {NOTICE_OF_CHANGES_DAYS} days' notice and a pro-rated refund of any prepaid subscription
          time we can no longer provide. Sections 4 and 7 (as to deleted content), and 12 through 18
          continue after your account ends.
        </p>
      </LegalSection>

      <LegalSection title="12. Disclaimers">
        <p className="uppercase">
          <strong>
            The Service is provided "as is" and "as available". To the fullest extent the law
            allows, {LEGAL_ENTITY} disclaims all warranties, express or implied, including
            warranties of merchantability, fitness for a particular purpose, title and
            non-infringement. We don't promise the Service will be uninterrupted, error-free or
            secure, that AI results will be accurate, or that shops or their services will meet your
            expectations.
          </strong>
        </p>
      </LegalSection>

      <LegalSection title="13. Limit of liability">
        <p className="uppercase">
          <strong>
            To the fullest extent the law allows, {LEGAL_ENTITY} will not be liable for any
            indirect, incidental, special, consequential or punitive damages, or for lost profits,
            revenue, data or goodwill, arising from or related to the Service. Our total liability
            for all claims related to the Service is limited to the greater of the amount you paid
            us in the 12 months before the claim arose or $100.
          </strong>
        </p>
        <p>
          Some states don't allow these limits, so they may not fully apply to you. Nothing in these
          Terms limits liability that can't be limited by law, such as for fraud or gross
          negligence.
        </p>
      </LegalSection>

      <LegalSection title="14. Indemnity">
        <p>
          If you use the Service for a business, you agree to defend and indemnify {LEGAL_ENTITY}{" "}
          against claims, losses and costs (including reasonable attorneys' fees) arising from your
          services to customers, Your Content, or your breach of these Terms or the law.
        </p>
      </LegalSection>

      <LegalSection title="15. Disputes and arbitration">
        <p>
          <strong>Please read this section carefully. It affects your right to go to court.</strong>
        </p>
        <ul>
          <li>
            <strong>Talk to us first.</strong> Before starting a claim, send a written description
            of the dispute to {LEGAL_EMAIL}. We'll try to resolve it informally within 60 days.
          </li>
          <li>
            <strong>Binding arbitration.</strong> Any dispute between you and {LEGAL_ENTITY} related
            to the Service or these Terms that isn't resolved informally will be decided by binding
            individual arbitration administered by the American Arbitration Association under its
            Consumer Arbitration Rules (or its Commercial Arbitration Rules if you use the Service
            for a business). The arbitration can be held by video, by phone, on written submissions,
            or in the county where you live. The arbitrator may award the same individual relief a
            court could.
          </li>
          <li>
            <strong>Fees.</strong> For consumer claims, we will pay any filing, administrative and
            arbitrator fees above what you would pay to file in court, unless the arbitrator finds
            your claim frivolous.
          </li>
          <li>
            <strong>Small claims.</strong> Either of us may instead bring an individual claim in
            small claims court if it qualifies.
          </li>
          <li>
            <strong>No class actions.</strong> Claims may be brought only individually, not as a
            plaintiff or class member in any class, collective or representative proceeding, and the
            arbitrator may not combine claims of more than one person. If this class waiver is found
            unenforceable for a claim, that claim must be decided in court, not arbitration.
          </li>
          <li>
            <strong>Exceptions.</strong> Either of us may go to court to stop infringement or misuse
            of intellectual property, or unauthorized access to the Service.
          </li>
          <li>
            <strong>Opting out.</strong> You can opt out of this arbitration agreement by emailing{" "}
            {LEGAL_EMAIL} within {ARBITRATION_OPT_OUT_DAYS} days of first accepting these Terms,
            with your name, your account email and a statement that you opt out. Opting out doesn't
            affect any other part of these Terms.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="16. Governing law">
        <p>
          The Federal Arbitration Act governs section 15. Otherwise, these Terms are governed by the
          laws of the State of {GOVERNING_STATE}, without regard to its conflict-of-law rules. Any
          claim that goes to court under these Terms will be heard in the state or federal courts
          located in {GOVERNING_STATE}, unless the law where you live gives you the right to sue at
          home. This does not take away any protection the consumer laws of your own state give you.
        </p>
      </LegalSection>

      <LegalSection title="17. Changes to these Terms">
        <p>
          We may update these Terms. We'll post the new version here with a new "Last updated" date,
          and for significant changes we'll tell account holders by email or in the app at least{" "}
          {NOTICE_OF_CHANGES_DAYS} days before they take effect. If you keep using the Service after
          that, you accept the new Terms. Changes don't apply to a dispute we already know about.
        </p>
      </LegalSection>

      <LegalSection title="18. General">
        <p>
          These Terms, with the Privacy Policy and Cancellation Policy, are the whole agreement
          between you and us about the Service. If any part is found unenforceable, the rest stays
          in effect. Our not enforcing a term is not a waiver. You may not transfer these Terms
          without our consent; we may transfer them as part of a merger, acquisition or sale of
          assets. Neither of us is responsible for delays caused by events outside our reasonable
          control.
        </p>
      </LegalSection>

      <LegalSection title="19. Contact">
        <p>
          Questions about these Terms? <LegalContact />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
