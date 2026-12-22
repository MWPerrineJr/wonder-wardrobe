import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { inspectPaymentsConfig, type PaymentsDiagnostic } from "@/lib/payments-env";

export type JobOpsRow = {
  jobName: string;
  status: string;
  pausedReason: string | null;
  lastRunAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
};

export type OpsDiagnosticsView = PaymentsDiagnostic & {
  /** "denied" means the signed-in user is not platform staff, so the numbers below are placeholders. */
  access: "granted" | "denied";
  appUrlConfigured: boolean;
  /**
   * The hostname in the request URL, before any forwarded header. On the live
   * site it must never be localhost: only then is x-forwarded-host trusted (R27).
   */
  requestHostname: string | null;
  jobs: JobOpsRow[];
  webhook: {
    processing: number;
    failed: number;
    completedLastDay: number;
  };
  calendarOutboxPending: number;
};

function requestHostname(): string | null {
  const url = getRequest()?.url;
  return url && URL.canParse(url) ? new URL(url).hostname : null;
}

export const getPaymentsDiagnostics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OpsDiagnosticsView> => {
    const diagnostic = inspectPaymentsConfig();
    const base: OpsDiagnosticsView = {
      ...diagnostic,
      access: "denied",
      appUrlConfigured: Boolean(process.env["APP_URL"]?.trim()),
      requestHostname: requestHostname(),
      jobs: [],
      webhook: { processing: 0, failed: 0, completedLastDay: 0 },
      calendarOutboxPending: 0,
    };

    // Platform-wide diagnostics are operator-only: require the admin role.
    const { data: isAdmin, error: roleErr } = await context.supabase.rpc("is_admin");
    if (roleErr || isAdmin !== true) {
      return base;
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [jobsRes, processingRes, failedRes, completedRes, outboxRes] = await Promise.all([
      supabaseAdmin
        .from("ai_job_state")
        .select("job_name, status, paused_reason, last_run_at, last_error, consecutive_failures")
        .order("job_name"),
      supabaseAdmin
        .from("stripe_webhook_events")
        .select("stripe_event_id", { count: "exact", head: true })
        .eq("status", "processing"),
      supabaseAdmin
        .from("stripe_webhook_events")
        .select("stripe_event_id", { count: "exact", head: true })
        .eq("status", "failed"),
      supabaseAdmin
        .from("stripe_webhook_events")
        .select("stripe_event_id", { count: "exact", head: true })
        .eq("status", "completed")
        .gte("updated_at", dayAgo),
      supabaseAdmin
        .from("booking_calendar_outbox")
        .select("id", { count: "exact", head: true })
        .is("processed_at", null),
    ]);

    return {
      ...base,
      access: "granted",
      jobs: (jobsRes.data ?? []).map((row) => ({
        jobName: row.job_name,
        status: row.status,
        pausedReason: row.paused_reason,
        lastRunAt: row.last_run_at,
        lastError: row.last_error,
        consecutiveFailures: row.consecutive_failures,
      })),
      webhook: {
        processing: processingRes.count ?? 0,
        failed: failedRes.count ?? 0,
        completedLastDay: completedRes.count ?? 0,
      },
      calendarOutboxPending: outboxRes.count ?? 0,
    };
  });
