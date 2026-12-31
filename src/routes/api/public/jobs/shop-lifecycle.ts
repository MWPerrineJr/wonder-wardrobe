import { createFileRoute } from "@tanstack/react-router";

import { runScheduledJob } from "@/lib/jobs.server";
import { matchAllPlans } from "@/lib/plan-barbers.server";
import {
  deletionDate,
  isShopDeletionEnabled,
  nextLifecycleAction,
  type LifecycleAction,
} from "@/lib/shop-lifecycle";

const MAX_PER_RUN = 50;

type Admin = Parameters<Parameters<typeof runScheduledJob>[2]>[0]["admin"];

const formatDate = (date: Date) =>
  date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

/**
 * Daily: carry out the Cancellation Policy for shops whose plan has lapsed.
 * Offline at once (shop_is_live already hides the page and refuses bookings),
 * an email that day, a reminder 7 days before deletion, then permanent
 * deletion 30 days after going offline, unless the shop is live again first.
 * Deletion only happens when SHOP_DELETION_ENABLED=true; otherwise it is logged.
 * Then every running plan is checked against its shop's team (spec R12).
 */
export const Route = createFileRoute("/api/public/jobs/shop-lifecycle")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) =>
        runScheduledJob(request, "shop-lifecycle", async ({ admin, lease }) => {
          if (lease.probeOnly) return Response.json({ paused: true });

          const { data: shops, error } = await admin.rpc("shop_lifecycle_candidates");
          if (error) throw new Error(error.message);

          const deletionEnabled = isShopDeletionEnabled(process.env["SHOP_DELETION_ENABLED"]);
          const counts: Record<LifecycleAction | "failed" | "deletion_held", number> = {
            restore: 0,
            mark_offline: 0,
            send_offline_notice: 0,
            send_reminder: 0,
            delete: 0,
            none: 0,
            failed: 0,
            deletion_held: 0,
          };

          for (const shop of (shops ?? []).slice(0, MAX_PER_RUN)) {
            const action = nextLifecycleAction({
              isLive: shop.is_live,
              offlineSince: shop.offline_since,
              offlineNoticeSentAt: shop.offline_notice_sent_at,
              deletionReminderSentAt: shop.deletion_reminder_sent_at,
            });
            try {
              if (action === "delete" && !deletionEnabled) {
                counts.deletion_held += 1;
                console.info("shop-lifecycle: deletion held", { shop_id: shop.shop_id });
                continue;
              }
              await applyAction(admin, shop, action);
              counts[action] += 1;
            } catch (err) {
              counts.failed += 1;
              console.error("shop-lifecycle failed", {
                shop_id: shop.shop_id,
                action,
                error: String(err),
              });
            }
          }

          const plans = await matchAllPlans(admin);
          return Response.json({ ...counts, deletionEnabled, plans });
        }),
    },
  },
});

type Candidate = {
  shop_id: string;
  owner_id: string;
  shop_name: string;
  offline_since: string | null;
};

async function applyAction(admin: Admin, shop: Candidate, action: LifecycleAction) {
  const now = new Date().toISOString();
  switch (action) {
    case "none":
      return;
    case "restore":
      return updateShop(admin, shop.shop_id, {
        offline_since: null,
        offline_notice_sent_at: null,
        deletion_reminder_sent_at: null,
      });
    case "mark_offline":
      await updateShop(admin, shop.shop_id, { offline_since: now });
      await emailOwner(admin, { ...shop, offline_since: now }, "offline");
      return updateShop(admin, shop.shop_id, { offline_notice_sent_at: now });
    case "send_offline_notice":
      await emailOwner(admin, shop, "offline");
      return updateShop(admin, shop.shop_id, { offline_notice_sent_at: now });
    case "send_reminder":
      await emailOwner(admin, shop, "reminder");
      return updateShop(admin, shop.shop_id, { deletion_reminder_sent_at: now });
    case "delete": {
      // Re-check right before an irreversible step: a payment may have just landed.
      const { data: live, error } = await admin.rpc("shop_is_live", { _shop_id: shop.shop_id });
      if (error) throw new Error(error.message);
      if (live) return;
      const { deleteShopPermanently } = await import("@/lib/shop-deletion.server");
      await deleteShopPermanently(admin, shop.shop_id);
      console.info("shop-lifecycle: shop deleted", { shop_id: shop.shop_id });
      return;
    }
  }
}

async function updateShop(
  admin: Admin,
  shopId: string,
  patch: {
    offline_since?: string | null;
    offline_notice_sent_at?: string | null;
    deletion_reminder_sent_at?: string | null;
  },
) {
  const { error } = await admin.from("shops").update(patch).eq("id", shopId);
  if (error) throw new Error(error.message);
}

/** No owner email on file still counts as notified, so the schedule can proceed. */
async function emailOwner(admin: Admin, shop: Candidate, variant: "offline" | "reminder") {
  if (!shop.offline_since) throw new Error("offline_since is required to date the deletion");
  const { data: owner } = await admin.auth.admin.getUserById(shop.owner_id);
  const user = owner?.user;
  if (!user?.email) {
    console.warn("shop-lifecycle: owner has no email", { shop_id: shop.shop_id });
    return;
  }
  const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
  const { CANONICAL_ORIGIN } = await import("@/lib/site-origin");
  const { OWNER_CONTACT_EMAIL } = await import("@/lib/support");
  await sendTemplateEmail("shop-offline-notice", user.email, {
    idempotencyKey: `shop-${variant}-${shop.shop_id}-${shop.offline_since}`,
    replyTo: OWNER_CONTACT_EMAIL,
    templateData: {
      variant,
      ownerName: (user.user_metadata?.["full_name"] as string | undefined) ?? null,
      shopName: shop.shop_name,
      deletionDate: formatDate(deletionDate(shop.offline_since)),
      plansUrl: `${CANONICAL_ORIGIN}/owner/subscribe`,
      salesUrl: `${CANONICAL_ORIGIN}/owner`,
      cancellationUrl: `${CANONICAL_ORIGIN}/cancellation`,
    },
  });
}
