import { z } from "zod";

import { HEARD_ABOUT_VALUES } from "./attribution.ts";
import { DEFAULT_TIME_ZONE, isTimeZone } from "./booking-time.ts";
import { categorySchema } from "./categories.ts";

export const providerNameSchema = z.string().trim().min(2, "Enter the provider's name").max(80);

export const timeZoneSchema = z.string().refine(isTimeZone, "Choose a time zone from the list");

export const CreateShopInput = z.object({
  name: z.string().min(2).max(80),
  owner_display_name: providerNameSchema,
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only"),
  description: z.string().max(500).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  // Taken from the owner's device. An odd one must not stop them opening a shop.
  timezone: timeZoneSchema.catch(DEFAULT_TIME_ZONE),
  categories: categorySchema.optional().default([]),
  heard_about: z.enum(HEARD_ABOUT_VALUES).optional().nullable(),
  heard_about_detail: z.string().trim().max(120).optional().nullable(),
  campaign: z
    .object({
      utm_source: z.string().trim().max(120).nullable().optional(),
      utm_medium: z.string().trim().max(120).nullable().optional(),
      utm_campaign: z.string().trim().max(160).nullable().optional(),
      utm_content: z.string().trim().max(160).nullable().optional(),
      utm_term: z.string().trim().max(160).nullable().optional(),
      landing_referrer: z.string().trim().max(500).nullable().optional(),
      first_touch_at: z.string().datetime().nullable().optional(),
    })
    .optional()
    .nullable(),
  services: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        duration_minutes: z.number().int().positive().max(600),
        price_cents: z.number().int().nonnegative().max(1_000_000),
        category: z
          .enum([
            "hair_barber",
            "nails",
            "waxing",
            "makeup",
            "massage",
            "skincare_facials",
            "brows_lashes",
            "spa_wellness",
            "esthetician",
          ] as const)
          .default("hair_barber"),
      }),
    )
    .max(10)
    .optional()
    .default([]),
});

export const UpdateShopInput = z.object({
  shopId: z.string().uuid(),
  patch: z.object({
    name: z.string().min(2).max(80).optional(),
    description: z.string().max(1000).nullable().optional(),
    address: z.string().max(200).nullable().optional(),
    timezone: timeZoneSchema.optional(),
    cover_image_url: z.string().url().max(2048).nullable().optional(),
    categories: categorySchema.optional(),
    prepay_mode: z.enum(["off", "deposit", "full"]).optional(),
    deposit_percent: z.number().int().min(5).max(100).optional(),
    cancel_free_hours: z.number().int().min(0).max(168).optional(),
    late_cancel_fee_percent: z.number().int().min(0).max(100).optional(),
    reschedule_allowed: z.boolean().optional(),
    reschedule_min_hours: z.number().int().min(0).max(168).optional(),
    // Thousandths of a percent: 8.875% is 8875.
    tax_rate_thousandths: z.number().int().min(0).max(30_000).optional(),
    tax_services: z.boolean().optional(),
    tax_products: z.boolean().optional(),
    cash_discount_basis_points: z.number().int().min(0).max(2_000).optional(),
    google_review_url: z
      .string()
      .trim()
      .url("Enter a full link starting with https://")
      .startsWith("https://", "The review link must start with https://")
      .max(500)
      .nullable()
      .optional()
      .or(z.literal("")),
  }),
});

export const ShopLinksInput = z.object({
  shopId: z.string().uuid(),
  links: z.object({
    instagram: z.string().max(300).default(""),
    facebook: z.string().max(300).default(""),
    tiktok: z.string().max(300).default(""),
    x: z.string().max(300).default(""),
    youtube: z.string().max(300).default(""),
    website: z.string().max(300).default(""),
    contact_phone: z.string().max(30).default(""),
    whatsapp: z.string().max(30).default(""),
    custom: z
      .array(z.object({ label: z.string().max(30), url: z.string().max(300) }))
      .max(5)
      .default([]),
  }),
});

export const ServiceFields = z.object({
  name: z.string().trim().min(2, "Service name is required").max(80),
  description: z.string().max(500).nullable().optional(),
  duration_minutes: z.number().int().min(5, "Duration must be at least 5 minutes").max(600),
  price_cents: z.number().int().nonnegative().max(1_000_000),
  is_active: z.boolean().optional(),
  category: z.enum([
    "hair_barber",
    "nails",
    "waxing",
    "makeup",
    "massage",
    "skincare_facials",
    "brows_lashes",
    "spa_wellness",
    "esthetician",
  ] as const),
});

// Only new services get the default. Zod 4 fills in defaults inside optional fields,
// so a default on ServiceFields would reset the category on every partial update (R19).
export const CreateServiceFields = ServiceFields.extend({
  category: ServiceFields.shape.category.default("hair_barber"),
});

export const UpdateServiceFields = ServiceFields.partial();

export const HourRow = z
  .object({
    weekday: z.number().int().min(0).max(6),
    open_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    close_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    is_closed: z.boolean(),
  })
  .refine((h) => h.is_closed || h.close_time > h.open_time, {
    message: "Closing time must be after opening time",
  });
