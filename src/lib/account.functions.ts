import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { dbError } from "@/lib/db-error";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CancellationPolicy } from "@/lib/cancellation";
import {
  AccountDeletionBlockedError,
  DELETE_CONFIRMATION_WORD,
  isDeletionConfirmed,
  type AccountDeletionSummary,
} from "@/lib/account-deletion";
import { SUPPORT_EMAIL } from "@/lib/support";

export type MyProfile = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
};

export type MyBooking = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  price_cents: number | null;
  payment_status: string | null;
  amount_paid_cents: number | null;
  refunded_cents?: number | null;
  cancellation_reason?: string | null;
  notes: string | null;
  shop: {
    id: string;
    name: string;
    slug: string | null;
    address?: string | null;
    timeZone: string;
  } | null;
  service: { id: string; name: string; duration_minutes: number | null } | null;
  provider: { id: string; display_name: string | null } | null;
  cancellation?: CancellationPolicy | null;
};

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyProfile> => {
    const { supabase, userId, claims } = context;
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_url, phone")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    return {
      id: userId,
      email: (claims as { email?: string } | null)?.email ?? null,
      full_name: data?.full_name ?? null,
      avatar_url: data?.avatar_url ?? null,
      phone: data?.phone ?? null,
    };
  });

const UpdateProfileInput = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(80).nullable().optional(),
  avatar_url: z.string().trim().url().max(500).nullable().optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[+()\d\s.-]*$/, "Phone can only contain digits and + ( ) - . spaces")
    .nullable()
    .optional(),
});

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => UpdateProfileInput.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const patch: { full_name?: string | null; avatar_url?: string | null; phone?: string | null } =
      {};
    if (data.full_name !== undefined) patch.full_name = data.full_name || null;
    if (data.avatar_url !== undefined) patch.avatar_url = data.avatar_url ? data.avatar_url : null;
    if (data.phone !== undefined) patch.phone = data.phone || null;
    const { data: saved, error } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", userId)
      .select("id, full_name, avatar_url, phone, updated_at")
      .single();
    if (error) throw error;
    return saved;
  });

export const cancelMyBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ bookingId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: mine, error } = await context.supabase
      .from("bookings")
      .select("id")
      .eq("id", data.bookingId)
      .eq("customer_id", context.userId)
      .maybeSingle();
    if (error) throw dbError(error, "account");
    if (!mine) throw new Error("Appointment not found");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { cancelBooking } = await import("@/lib/booking-cancellation.server");
    return cancelBooking(supabaseAdmin, mine.id, "customer");
  });

export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyBooking[]> => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("bookings")
      .select(
        `id, starts_at, ends_at, status, price_cents, payment_status, amount_paid_cents, refunded_cents, cancellation_reason, notes,
         shop:shops(id, name, slug, address, timezone, cancel_free_hours, late_cancel_fee_percent, reschedule_allowed, reschedule_min_hours),
         service:services(id, name, duration_minutes),
         provider:providers(id, display_name)`,
      )
      .eq("customer_id", userId)
      .eq("source", "online")
      .order("starts_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => {
      const shop = (
        row as unknown as {
          shop?: {
            id: string;
            name: string;
            slug: string | null;
            address?: string | null;
            timezone: string;
            cancel_free_hours?: number;
            late_cancel_fee_percent?: number;
            reschedule_allowed?: boolean;
            reschedule_min_hours?: number;
          } | null;
        }
      ).shop;
      return {
        ...(row as unknown as MyBooking),
        shop: shop
          ? {
              id: shop.id,
              name: shop.name,
              slug: shop.slug,
              address: shop.address ?? null,
              timeZone: shop.timezone,
            }
          : null,
        cancellation: shop
          ? {
              freeHours: shop.cancel_free_hours ?? 24,
              lateFeePercent: shop.late_cancel_fee_percent ?? 50,
              rescheduleAllowed: shop.reschedule_allowed ?? true,
              rescheduleMinHours: shop.reschedule_min_hours ?? 24,
            }
          : null,
      } as MyBooking;
    });
  });

/** What "Delete my account" will remove, shown before the user confirms. */
export const getMyAccountDeletionSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AccountDeletionSummary> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getAccountDeletionSummary } = await import("@/lib/account-deletion.server");
    return getAccountDeletionSummary(supabaseAdmin, context.userId);
  });

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({ confirmation: z.string() })
      .refine((d) => isDeletionConfirmed(d.confirmation), {
        message: `Type ${DELETE_CONFIRMATION_WORD} to confirm`,
      })
      .parse(data),
  )
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { deleteAccount } = await import("@/lib/account-deletion.server");
    try {
      await deleteAccount(supabaseAdmin, context.userId);
    } catch (err) {
      if (err instanceof AccountDeletionBlockedError) throw err;
      console.error("[account] deletion failed", { user_id: context.userId, error: String(err) });
      throw new Error(
        `We couldn't finish deleting your account. Please try again, or email ${SUPPORT_EMAIL}.`,
      );
    }
    return { deleted: true };
  });
