import { createFileRoute, Link } from "@tanstack/react-router";

import { LegalContact, LegalPage, LegalSection } from "@/components/legal-page";
import { LEGAL_EMAIL, LEGAL_ENTITY, PRODUCT_NAME, SHOP_DELETION_GRACE_DAYS } from "@/lib/legal";

const TITLE = `Privacy Policy — ${PRODUCT_NAME}`;
const DESCRIPTION = `What ${PRODUCT_NAME} collects, why, who it is shared with, and your choices.`;

// Days we allow ourselves to answer a privacy request; the strictest state deadline.
const REQUEST_RESPONSE_DAYS = 45;

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
    ],
  }),
  component: PrivacyPage,
});

const SERVICE_PROVIDERS = [
  ["Lovable Cloud (Supabase)", "hosting, database, sign-in and file storage"],
  ["Stripe", "subscription billing and shop payments"],
  ["Lovable email (Resend)", "account, booking and survey emails"],
  ["Lovable AI gateway and the AI model providers it uses", "feedback analysis and reports"],
  ["Google", "calendar sync, maps and Google sign-in"],
  ["Apple", "Apple sign-in"],
] as const;

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      summary={
        <p>
          {LEGAL_ENTITY} runs {PRODUCT_NAME}. We collect what we need to run bookings, billing and
          feedback, we share it only with the shop you deal with and the companies that help us run
          the Service, and <strong>we don't sell your personal information</strong> or use it for
          targeted advertising. You can see, correct or delete your data at any time, wherever you
          live in the United States.
        </p>
      }
    >
      <LegalSection title="1. Who this policy covers">
        <p>
          This policy explains how {LEGAL_ENTITY} ("we", "us") handles personal information on{" "}
          {PRODUCT_NAME} (the "Service"). It covers customers, shop owners and providers, and people
          who receive a feedback survey from a shop. Shops are independent businesses: when we
          handle their customers' information for them, such as bookings and survey responses, we do
          it on the shop's behalf, and the shop's own privacy practices also apply. This policy is
          part of our{" "}
          <Link to="/terms" className="text-primary underline">
            Terms of Service
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="2. What we collect">
        <p>
          <strong>Information you give us</strong>
        </p>
        <ul>
          <li>Account details: name, email, phone number, password and profile photo.</li>
          <li>
            Bookings: the shop, service, provider, time, your name, phone number and any notes.
          </li>
          <li>Feedback: your rating, comments, name and email.</li>
          <li>
            Shop details from owners: business name, address, description, photos, services, prices,
            hours and the names and emails of providers they add.
          </li>
          <li>
            Expenses a shop owner records: the date, amount, category, who was paid and any note.
          </li>
          <li>Messages you send to our support team.</li>
        </ul>
        <p>
          <strong>Information from shops and other companies</strong>
        </p>
        <ul>
          <li>
            Sales a shop records when you pay there: what you bought, the amounts and how you paid,
            linked to your booking.
          </li>
          <li>When a shop contacts you to invite you back: the date. We don't keep the message.</li>
          <li>
            A shop's customers' names and emails, so we can send post-visit surveys for the shop.
          </li>
          <li>
            When you pay on your phone at a shop: what you're paying for, the amount and any tip.
            You don't need an account, and the payment page doesn't show your name.
          </li>
          <li>
            From Stripe: payment status, the last digits and expiry of a card, and billing address.
            We never receive or store full card numbers.
          </li>
          <li>
            From Google or Apple, if you sign in with them: your name, email and profile photo.
          </li>
          <li>From a connected Google Calendar: busy times, and the booking events we create.</li>
        </ul>
        <p>
          <strong>Information collected automatically</strong>
        </p>
        <ul>
          <li>
            Device and usage data such as IP address, browser type, pages viewed and error logs,
            which keep the Service secure and working.
          </li>
          <li>
            Cookies and browser storage that keep you signed in and remember your settings. We don't
            use advertising cookies or third-party ad trackers.
          </li>
        </ul>
        <p>
          Please don't put health or other sensitive details in booking notes or feedback unless the
          shop needs them to serve you.
        </p>
      </LegalSection>

      <LegalSection title="3. How we use it">
        <ul>
          <li>to run the Service: accounts, shop pages, bookings and payments;</li>
          <li>to send post-visit surveys and show feedback to the shop it is about;</li>
          <li>
            to analyze feedback with automated tools, including AI models, which summarize it,
            measure sentiment, suggest replies and detect fake or abusive reviews;
          </li>
          <li>to bill subscriptions and send notices about renewals, trials and changes;</li>
          <li>to provide support, prevent fraud and abuse, and keep the Service secure;</li>
          <li>to understand and improve how the Service is used; and</li>
          <li>to meet legal obligations and enforce our Terms.</li>
        </ul>
        <p>
          The AI analysis doesn't make decisions that have legal or similarly significant effects on
          you. Feedback it holds back can be reviewed and restored by the shop.
        </p>
      </LegalSection>

      <LegalSection title="4. Google user data">
        <p>
          If a shop owner or provider connects Google Calendar, we use that access only to check
          when they are busy and to add, update and remove booking events on their calendar. We
          don't use Google data for advertising, sell it, or let people read it except where needed
          for security, to comply with the law, or with your permission. {PRODUCT_NAME}'s use and
          transfer of information received from Google APIs to any other app will adhere to the{" "}
          <a
            className="text-primary underline"
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. You can disconnect the calendar at any time from
          the owner dashboard.
        </p>
      </LegalSection>

      <LegalSection title="5. Who we share it with">
        <ul>
          <li>
            <strong>The shop you deal with.</strong> Your bookings and feedback go to the shop they
            are about.
          </li>
          <li>
            <strong>Only the shop's owner</strong> sees the shop's expenses and profit in the
            Service. The shop's providers and customers can't. An owner can download these records
            and choose who to give them to, such as an accountant.
          </li>
          <li>
            <strong>Companies that help us run the Service</strong>, which receive only what they
            need to do that work for us:
            <ul>
              {SERVICE_PROVIDERS.map(([name, purpose]) => (
                <li key={name}>
                  {name}: {purpose}
                </li>
              ))}
            </ul>
          </li>
          <li>
            <strong>Apps a shop owner connects.</strong> An owner can connect an AI assistant to
            their shop, which can then read that shop's data, such as bookings and feedback.
          </li>
          <li>
            <strong>For legal reasons</strong>: to comply with the law or a valid legal request, or
            to protect the rights and safety of people or the Service.
          </li>
          <li>
            <strong>In a business transfer</strong>, such as a merger or sale, where this policy
            will continue to protect your data.
          </li>
        </ul>
        <p>
          We don't sell personal information, share it for targeted advertising, or use it to build
          profiles about you. Because of that, we treat a browser's Global Privacy Control signal as
          already honored.
        </p>
      </LegalSection>

      <LegalSection title="6. Your rights and choices">
        <p>Wherever you live in the United States, you can ask us to:</p>
        <ul>
          <li>tell you what personal information we hold about you and give you a copy;</li>
          <li>correct information that is wrong;</li>
          <li>delete your information; and</li>
          <li>stop using it for any purpose you can opt out of under your state's law.</li>
        </ul>
        <p>
          You can delete your account yourself with <strong>Delete my account</strong> on your
          account page. For anything else, email {LEGAL_EMAIL}. We'll confirm your identity, usually
          by email, and reply within {REQUEST_RESPONSE_DAYS} days. You may use an authorized agent,
          who must show your written permission. If we turn down a request, you can appeal by
          replying to our answer, and we'll explain the outcome of the appeal. We won't treat you
          differently for using these rights.
        </p>
        <p>
          To stop survey emails from a shop, email {LEGAL_EMAIL} or ask the shop. Account and
          booking emails are needed to run your account and can't be turned off while it is open.
        </p>
      </LegalSection>

      <LegalSection title="7. How long we keep it">
        <ul>
          <li>Account information: until you delete your account.</li>
          <li>
            Shop data, including sales and expense records: while the shop's trial or subscription
            is active. When a term ends without renewing, the shop goes offline and its data is
            permanently deleted {SHOP_DELETION_GRACE_DAYS} days later. Until then, the owner can
            still download the shop's sales and expense records.
          </li>
          <li>
            Customer records in a shop's bookings and feedback: deleted with the shop. If you delete
            your customer account, we remove your name and contact details from those records and
            keep the rest for the shop's business records.
          </li>
          <li>
            Billing and tax records, and records needed to resolve disputes or prevent fraud: as
            long as the law requires.
          </li>
        </ul>
        <p>Deleted data is also removed from our backups as they expire on their normal cycle.</p>
      </LegalSection>

      <LegalSection title="8. Security">
        <p>
          We use encryption in transit, access controls that limit each account to its own data, and
          encrypted storage for connection keys such as calendar access. No system is perfectly
          secure, so please use a strong, unique password. If a breach affects your information,
          we'll notify you as the law requires.
        </p>
      </LegalSection>

      <LegalSection title="9. Children">
        <p>
          The Service is not directed to children under 13, and accounts are for adults. We don't
          knowingly collect personal information from children under 13. If you believe a child has
          given us information, email {LEGAL_EMAIL} and we'll delete it.
        </p>
      </LegalSection>

      <LegalSection title="10. Extra details for state privacy laws">
        <p>
          Several states, including California, Texas, Virginia and Colorado, ask businesses to
          summarize their practices this way. In the last 12 months we have collected these
          categories: identifiers (name, email, phone, IP address); customer records (address,
          billing details from Stripe); commercial information (bookings, sales, shop expenses and
          subscriptions); internet activity (usage and log data); and feedback content. They come
          from you, from shops, from your device and from the companies listed in section 5, and we
          use and share them only as described in sections 3 and 5. We don't sell or share personal
          information for cross-context behavioral advertising, don't use sensitive personal
          information to infer things about you, and haven't done so in the last 12 months.
        </p>
      </LegalSection>

      <LegalSection title="11. Changes to this policy">
        <p>
          We'll post any update here with a new "Last updated" date, and tell account holders by
          email or in the app before significant changes take effect.
        </p>
      </LegalSection>

      <LegalSection title="12. Contact">
        <p>
          Questions or requests about your privacy? <LegalContact />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
