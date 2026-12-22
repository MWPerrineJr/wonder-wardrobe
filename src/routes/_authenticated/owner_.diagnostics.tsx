import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { AccountNav } from "@/components/account-nav";
import { getPaymentsDiagnostics } from "@/lib/payments-diagnostics.functions";

const diagnosticsQuery = queryOptions({
  queryKey: ["payments-diagnostics"],
  queryFn: () => getPaymentsDiagnostics(),
});

export const Route = createFileRoute("/_authenticated/owner_/diagnostics")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Payment diagnostics — The Standing Chair" },
      {
        name: "description",
        content: "See which Stripe payment mode this deployment is running.",
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(diagnosticsQuery),
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center p-8 text-on-surface bg-background">
      <div>
        <h1 className="font-headline-md text-headline-md mb-2">Something went wrong</h1>
        <p className="text-on-surface-variant">{(error as Error).message}</p>
      </div>
    </div>
  ),
  component: DiagnosticsPage,
});

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-border-subtle last:border-0">
      <span className="text-on-surface-variant text-body-md">{label}</span>
      <span
        className={`text-right font-label-md text-label-md ${
          ok === false ? "text-destructive" : "text-on-surface"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function DiagnosticsPage() {
  const { data } = useSuspenseQuery(diagnosticsQuery);
  const mode = data.environment ?? "not set";

  if (data.access === "denied") {
    return (
      <div className="bg-background text-on-background font-body-md min-h-screen">
        <header className="border-b border-border-subtle bg-surface">
          <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
            <Link to="/" className="font-headline-md text-headline-md text-primary tracking-tight">
              The Standing Chair
            </Link>
            <AccountNav />
          </div>
        </header>
        <main className="max-w-xl mx-auto p-margin-mobile md:p-margin-desktop flex flex-col gap-4">
          <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Platform status
          </h1>
          <p className="text-on-surface-variant text-body-md">
            These technical checks are kept for The Standing Chair team, so there's nothing here for
            your shop. Payments and email are monitored on our side — if something looks wrong with
            your bookings or payouts, contact us and we'll look into it.
          </p>
          <Link to="/owner" className="text-label-md text-primary underline self-start">
            Back to dashboard
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-background text-on-background font-body-md min-h-screen">
      <header className="border-b border-border-subtle bg-surface">
        <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
          <Link to="/" className="font-headline-md text-headline-md text-primary tracking-tight">
            The Standing Chair
          </Link>
          <AccountNav />
        </div>
      </header>

      <main className="max-w-xl mx-auto p-margin-mobile md:p-margin-desktop flex flex-col gap-6">
        <div>
          <Link to="/owner" className="text-label-sm text-on-surface-variant hover:text-on-surface">
            ← Dashboard
          </Link>
          <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface mt-2">
            Payment diagnostics
          </h1>
          <p className="text-on-surface-variant text-body-md mt-1">
            This deployment has one payment mode. Live charges are never turned on just because a
            live Stripe key exists.
          </p>
        </div>

        <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm">
          <Row label="PAYMENTS_ENV" value={mode} ok={data.ok} />
          <Row label="Status" value={data.ok ? "Ready" : "Incomplete"} ok={data.ok} />
          <Row
            label="Stripe connection"
            value={data.stripeKeyConfigured ? "Configured" : "Missing"}
            ok={data.stripeKeyConfigured}
          />
          <Row
            label="Webhook secret"
            value={data.webhookSecretConfigured ? "Configured" : "Missing"}
            ok={data.webhookSecretConfigured}
          />
          <Row
            label="Lovable API key"
            value={data.lovableApiKeyConfigured ? "Configured" : "Missing"}
            ok={data.lovableApiKeyConfigured}
          />
          <Row
            label="APP_URL"
            value={data.appUrlConfigured ? "Configured" : "Missing"}
            ok={data.appUrlConfigured}
          />
          <Row label="Client token" value={data.clientToken} ok={data.clientToken !== "missing"} />
          <Row label="Webhook path" value={data.webhookPath ?? "—"} />
          <Row label="Address the server sees" value={data.requestHostname ?? "—"} />
        </section>

        <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm">
          <h2 className="font-headline-md text-headline-md text-on-surface mb-2">
            Stripe webhooks
          </h2>
          <p className="text-on-surface-variant text-body-sm mb-2">
            Stuck processing or failed rows need a retry from Stripe or a look at recent logs.
          </p>
          <Row
            label="Processing"
            value={String(data.webhook.processing)}
            ok={data.webhook.processing === 0}
          />
          <Row label="Failed" value={String(data.webhook.failed)} ok={data.webhook.failed === 0} />
          <Row label="Completed (24h)" value={String(data.webhook.completedLastDay)} />
          <Row
            label="Calendar outbox pending"
            value={String(data.calendarOutboxPending)}
            ok={data.calendarOutboxPending === 0}
          />
        </section>

        <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm">
          <h2 className="font-headline-md text-headline-md text-on-surface mb-2">
            Background jobs
          </h2>
          {data.jobs.length === 0 ? (
            <p className="text-on-surface-variant text-body-md">
              No job state yet, or this account is not a shop owner.
            </p>
          ) : (
            data.jobs.map((job) => (
              <div key={job.jobName} className="py-3 border-b border-border-subtle last:border-0">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-label-md text-label-md text-on-surface">{job.jobName}</span>
                  <span
                    className={`text-label-md ${
                      job.status === "paused" || job.consecutiveFailures > 0
                        ? "text-destructive"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {job.status}
                  </span>
                </div>
                <p className="text-body-sm text-on-surface-variant mt-1">
                  Failures: {job.consecutiveFailures}
                  {job.lastRunAt ? ` · Last run ${job.lastRunAt}` : ""}
                </p>
                {(job.pausedReason || job.lastError) && (
                  <p className="text-body-sm text-destructive mt-1">
                    {job.pausedReason ?? job.lastError}
                  </p>
                )}
              </div>
            ))
          )}
        </section>

        {!data.ok && data.issues.length > 0 && (
          <section className="bg-destructive/10 border border-destructive/30 rounded-xl p-6">
            <h2 className="font-headline-md text-headline-md text-destructive mb-2">Fix these</h2>
            <ul className="list-disc pl-5 flex flex-col gap-1 text-body-md text-on-surface">
              {data.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
