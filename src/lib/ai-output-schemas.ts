import { z } from "zod";

import { ABUSE_CATEGORIES, ABUSE_SEVERITIES, AUTHENTICITY_FLAGS } from "./feedback-moderation.ts";

// The schemas the model's structured answers are parsed against (spec R25).

export const briefingSchema = z.object({
  headline: z.string(),
  drivers: z
    .array(
      z.object({
        metric: z.string(),
        movement: z.string(),
        cause: z.string(),
        tone: z.enum(["positive", "negative", "watch"]),
      }),
    )
    .min(1),
  actions: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string(),
        impact: z.enum(["high", "medium", "low"]),
        evidence: z.string(),
      }),
    )
    .min(1),
  risks: z.array(z.string()),
});

export const SENTIMENTS = [
  "very_positive",
  "positive",
  "neutral",
  "negative",
  "very_negative",
] as const;
export const URGENCIES = ["low", "medium", "high"] as const;

export const reviewSchema = z.object({
  sentiment_label: z.enum(SENTIMENTS),
  sentiment_score: z.number(),
  emotion: z.string(),
  urgency: z.enum(URGENCIES),
  summary: z.string(),
  explanation: z.string(),
  key_phrases: z.array(z.string()),
  recommended_response: z.string(),
  moderation: z.object({
    authenticity_risk: z.number(),
    authenticity_flags: z.array(z.enum(AUTHENTICITY_FLAGS)),
    abuse_categories: z.array(z.enum(ABUSE_CATEGORIES)),
    abuse_severity: z.enum(ABUSE_SEVERITIES),
    reason: z.string(),
  }),
});

export const themeSchema = z.object({
  theme: z.string(),
  mentions: z.number(),
  evidence: z.array(z.string()),
});

export const suggestionSchema = z.object({
  title: z.string(),
  detail: z.string(),
  impact: z.enum(["high", "medium", "low"]),
  evidence: z.array(z.string()),
});

export const reportSchema = z.object({
  summary: z.string(),
  praise_themes: z.array(themeSchema),
  complaint_themes: z.array(themeSchema),
  suggestions: z.array(suggestionSchema),
});
