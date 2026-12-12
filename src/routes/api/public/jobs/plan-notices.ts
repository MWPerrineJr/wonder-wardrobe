import { createFileRoute } from "@tanstack/react-router";

import { runScheduledJob } from "@/lib/jobs.server";

const MAX_PER_RUN = 25;

const formatNoticeDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

/**
 * One-time paid-only notice to owners of shops that predate the change. Not on
 * a schedule: it runs only when called with the job secret, after the owner
 * of the platform approves the send. Each shop is emailed at most once
 * (plan_notice_sent_at plus a per-shop idempotency key); re-running continues
 * where the last run stopped.
 */
export const Route = createFileRoute("/api/public/jobs/plan-notices")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) =>
        runScheduledJob(request, "plan-notices", async ({ admin, lease }) => {
          if (lease.probeOnly) return Response.json({ paused: true });

          const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
          const { CANONICAL_ORIGIN } = await import("@/lib/site-origin");
          const { OWNER_CONTACT_EMAIL } = await import("@/lib/support");

          const { data: shops, error } = await admin
            .from("shops")
            .select("id, name, owner_id, free_until")
            .gt("free_until", new Date().toISOString())
            .is("plan_notice_sent_at", null)
            .order("created_at", { ascending: true })
            .limit(MAX_PER_RUN);
          if (error) throw new Error(error.message);

          const counts = { sent: 0, skipped: 0, failed: 0 };
          for (const shop of shops ?? []) {
            try {
              const { data: paying, error: payErr } = await admin.rpc("shop_has_active_analytics", {
                _shop_id: shop.id,
                _env: "live",
              });
              if (payErr) throw new Error(payErr.message);

              // Shops already on a plan or comp grant need no notice; mark them
              // so they are not reconsidered on the next run.
              if (!paying) {
                const { data: owner } = await admin.auth.admin.getUserById(shop.owner_id);
                const user = owner?.user;
                const email = user?.email;
                if (!user || !email) {
                  counts.skipped += 1;
                  continue;
                }
                await sendTemplateEmail("plan-change-notice", email, {
                  idempotencyKey: `plan-change-notice-${shop.id}`,
                  replyTo: OWNER_CONTACT_EMAIL,
                  templateData: {
                    ownerName: (user.user_metadata?.["full_name"] as string | undefined) ?? null,
                    shopName: shop.name,
                    freeUntil: formatNoticeDate(shop.free_until!),
                    plansUrl: `${CANONICAL_ORIGIN}/owner/subscribe`,
                    cancellationUrl: `${CANONICAL_ORIGIN}/cancellation`,
                  },
                });
                counts.sent += 1;
              } else {
                counts.skipped += 1;
              }

              const { error: markErr } = await admin
                .from("shops")
                .update({ plan_notice_sent_at: new Date().toISOString() })
                .eq("id", shop.id);
              if (markErr) throw new Error(markErr.message);
            } catch (err) {
              counts.failed += 1;
              console.error("plan-change-notice failed", { shop_id: shop.id, error: String(err) });
            }
          }

          return Response.json({ ...counts, remaining: (shops?.length ?? 0) === MAX_PER_RUN });
        }),
    },
  },
});
