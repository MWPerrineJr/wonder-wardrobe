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

interface ShopOfflineNoticeProps {
  variant?: "offline" | "reminder";
  ownerName?: string;
  shopName?: string;
  deletionDate?: string;
  plansUrl?: string;
  salesUrl?: string;
  cancellationUrl?: string;
}

// Sent by the shop-lifecycle job: once when a shop goes offline, and once
// 7 days before it is deleted. Account mail about the owner's own shop.
const ShopOfflineNoticeEmail = ({
  variant = "offline",
  ownerName,
  shopName,
  deletionDate,
  plansUrl,
  salesUrl,
  cancellationUrl,
}: ShopOfflineNoticeProps) => {
  const greeting = ownerName?.trim() ? `Hi ${ownerName.trim()},` : "Hi there,";
  const shop = shopName?.trim() || "your shop";
  const date = deletionDate?.trim() || "in 30 days";
  const reminder = variant === "reminder";

  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>
        {reminder
          ? `${shop} will be deleted on ${date}`
          : `${shop} is offline until you choose a plan`}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>
            {reminder ? `${shop} will be deleted on ${date}` : `${shop} is offline`}
          </Heading>
          <Text style={text}>{greeting}</Text>
          <Text style={text}>
            {reminder
              ? `This is a reminder that ${shop} has been offline since its plan ended.`
              : `The plan for ${shop} has ended, so your shop page and booking link are now offline and customers can't book with you.`}
          </Text>
          <Section style={section}>
            <Text style={sectionText}>
              Everything is saved until <strong>{date}</strong>. Choose a plan before then and your
              shop comes back exactly as you left it.
            </Text>
          </Section>
          {plansUrl ? (
            <Text style={text}>
              <Link href={plansUrl} style={button}>
                Choose a plan
              </Link>
            </Text>
          ) : null}
          {salesUrl ? (
            <Text style={text}>
              Need your records? You can still{" "}
              <Link href={salesUrl} style={link}>
                download your sales and expenses
              </Link>{" "}
              from your dashboard until then.
            </Text>
          ) : null}
          <Text style={text}>
            On {date}, the shop and all of its data, including services, bookings, sales, expenses,
            customer feedback and reports, are permanently deleted and can't be recovered. If
            customers have upcoming appointments with you, please let them know.
            {cancellationUrl ? (
              <>
                {" "}
                See our{" "}
                <Link href={cancellationUrl} style={link}>
                  Cancellation Policy
                </Link>{" "}
                for details.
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
  component: ShopOfflineNoticeEmail as TemplateEntry["component"],
  subject: (data: Record<string, unknown>) => {
    const shop = typeof data["shopName"] === "string" ? data["shopName"] : "Your shop";
    const date = typeof data["deletionDate"] === "string" ? data["deletionDate"] : "soon";
    return data["variant"] === "reminder"
      ? `${shop} will be deleted on ${date}`
      : `${shop} is offline — choose a plan by ${date} to keep it`;
  },
  displayName: "Shop offline / deletion reminder",
  previewData: {
    variant: "offline",
    ownerName: "Jordan",
    shopName: "Crown & Cut",
    deletionDate: "March 3, 2027",
    plansUrl: "https://thestandingchair.com/owner/subscribe",
    salesUrl: "https://thestandingchair.com/owner",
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
