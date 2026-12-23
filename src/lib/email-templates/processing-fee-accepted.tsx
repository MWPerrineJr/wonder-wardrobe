import * as React from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import { PROCESSING_FEE_TERMS } from "@/lib/processing-fee";

import { BRAND, container, h1, main } from "./brand";
import type { TemplateEntry } from "./registry";

interface ProcessingFeeAcceptedProps {
  shopName?: string;
}

// Sent once when an owner accepts the processing fee, as a copy for their records.
const ProcessingFeeAcceptedEmail = ({ shopName }: ProcessingFeeAcceptedProps) => {
  const shop = shopName?.trim() || "your shop";

  return (
    <Html lang="en" dir="ltr">
      <Head />
      <Preview>The processing fee you accepted for {shop}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Your processing fee</Heading>
          <Text style={text}>
            You accepted the processing fee for <strong>{shop}</strong>. Here it is again, for your
            records.
          </Text>
          <Section style={section}>
            <Text style={sectionText}>{PROCESSING_FEE_TERMS.cost}</Text>
            <Text style={sectionText}>{PROCESSING_FEE_TERMS.refunds}</Text>
            <Text style={sectionText}>{PROCESSING_FEE_TERMS.choice}</Text>
          </Section>
          <Text style={text}>
            To stop taking payments through the app, open Payments in your dashboard and choose "No
            prepayment". Questions? Just reply to this email.
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export const template = {
  component: ProcessingFeeAcceptedEmail as TemplateEntry["component"],
  subject: "The processing fee for payments through The Standing Chair",
  displayName: "Processing fee accepted",
  previewData: { shopName: "Crown & Cut" },
} satisfies TemplateEntry;

const text = { fontSize: "16px", lineHeight: "1.6", margin: "0 0 16px" };

const section = {
  backgroundColor: BRAND.surface,
  borderRadius: "10px",
  padding: "14px 16px 2px",
  margin: "0 0 16px",
};

const sectionText = { fontSize: "16px", lineHeight: "1.6", margin: "0 0 12px" };
