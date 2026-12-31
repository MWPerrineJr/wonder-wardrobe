import * as React from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import type { TemplateEntry } from "./registry";

interface PlanChangeNoticeProps {
  ownerName?: string;
  shopName?: string;
  freeUntil?: string;
  plansUrl?: string;
  cancellationUrl?: string;
}

// A service-change notice to existing owners, so it is transactional mail.
const PlanChangeNoticeEmail = ({
  ownerName,
  shopName,
  freeUntil,
  plansUrl,
  cancellationUrl,
}: PlanChangeNoticeProps) => {
  const greeting = ownerName?.trim() ? `Hi ${ownerName.trim()},` : "Hi there,";
  const shop = shopName?.trim() || "your shop";
  const until = freeUntil?.trim() || "30 days from today";

  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>
        {shop} stays live free until {until}. After that, a plan keeps it online.
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>A change to The Standing Chair</Heading>
          <Text style={text}>{greeting}</Text>
          <Text style={text}>
            We're ending the free plan. From now on, a shop page and booking tool stay online with a
            paid plan, which includes surveys, AI feedback analysis and analytics.
          </Text>
          <Section style={section}>
            <Text style={sectionText}>
              <strong>{shop}</strong> stays live, free, until <strong>{until}</strong>. Nothing
              changes before then.
            </Text>
          </Section>
          <Text style={text}>
            To keep it live after that, choose a plan. If you choose one now, you won't be charged
            before {until}. The price is $120 a month or $1,000 a year for each barber taking
            bookings. Plans renew automatically until you turn off auto-renew, and payments aren't
            refundable.
          </Text>
          {plansUrl ? (
            <Text style={text}>
              <Link href={plansUrl} style={button}>
                Choose a plan
              </Link>
            </Text>
          ) : null}
          <Text style={text}>
            If you don't choose a plan, your shop page and booking link go offline on {until}, so
            please tell any customers with later appointments. The shop and its data are deleted 30
            days after that.
            {cancellationUrl ? (
              <>
                {" "}
                The full details are in our{" "}
                <Link href={cancellationUrl} style={link}>
                  Cancellation Policy
                </Link>
                .
              </>
            ) : null}
          </Text>
          <Hr style={hr} />
          <Text style={text}>Questions? Just reply to this email.</Text>
          <Text style={signature}>
            Michael
            <br />
            Pandagentic — maker of The Standing Chair
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: PlanChangeNoticeEmail as TemplateEntry["component"],
  subject: (data: Record<string, unknown>) =>
    typeof data["shopName"] === "string"
      ? `${data["shopName"]} stays free until ${String(data["freeUntil"] ?? "")} — then a plan keeps it live`
      : "Your shop stays free for 30 more days — then a plan keeps it live",
  displayName: "Paid-only plan change notice",
  previewData: {
    ownerName: "Jordan",
    shopName: "Crown & Cut",
    freeUntil: "January 11, 2027",
    plansUrl: "https://thestandingchair.com/owner/subscribe",
    cancellationUrl: "https://thestandingchair.com/cancellation",
  },
} satisfies TemplateEntry;

const main = {
  backgroundColor: "#ffffff",
  fontFamily: "Figtree, Helvetica, Arial, sans-serif",
  color: "#1c1a17",
};

const container = { padding: "32px 28px", maxWidth: "560px" };

const heading = {
  fontSize: "24px",
  lineHeight: "1.25",
  fontWeight: 700,
  color: "#1c1a17",
  margin: "0 0 20px",
};

const text = { fontSize: "16px", lineHeight: "1.6", margin: "0 0 16px" };

const section = {
  backgroundColor: "#faf8f5",
  borderRadius: "10px",
  padding: "14px 16px",
  margin: "0 0 16px",
};

const sectionText = { ...text, margin: "0" };

const link = { color: "#8a6d3b", textDecoration: "underline" };

const button = {
  backgroundColor: "#8a6d3b",
  color: "#ffffff",
  padding: "10px 18px",
  borderRadius: "8px",
  textDecoration: "none",
  fontWeight: 700,
};

const hr = { borderColor: "#e7e2da", margin: "24px 0" };

const signature = { fontSize: "16px", lineHeight: "1.6", margin: "0", color: "#57534e" };
