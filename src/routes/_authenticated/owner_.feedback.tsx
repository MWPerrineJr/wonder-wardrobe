import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { setFeedbackQuarantine } from "@/lib/clients.functions";
import { hasHiddenText } from "@/lib/feedback-moderation";

import { AccountNav } from "@/components/account-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getMyShops } from "@/lib/shops.functions";
import {
  getShopReport,
  listFeedback,
  regenerateShopReport,
  updateFeedbackStatus,
  type FeedbackRow,
} from "@/lib/feedback.functions";
import { AnalyticsUpgradePanel, ManageBillingButton } from "@/components/analytics-upgrade-panel";
import { PaymentTestModeBanner } from "@/components/payment-test-banner";
import { getStripeEnvironment } from "@/lib/stripe";

const myShopsQuery = queryOptions({
  queryKey: ["owner", "shops"],
  queryFn: () => getMyShops(),
});

export const Route = createFileRoute("/_authenticated/owner_/feedback")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Feedback Intelligence — The Standing Chair" },
      {
        name: "description",
        content: "AI-powered customer feedback insights for your business.",
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(myShopsQuery),
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center p-8 text-on-surface bg-background">
      <div>
        <h1 className="font-headline-md text-headline-md mb-2">Something went wrong</h1>
        <p className="text-on-surface-variant">{(error as Error).message}</p>
      </div>
    </div>
  ),
  notFoundComponent: () => <div className="p-8 text-on-surface">Not found.</div>,
  component: FeedbackPage,
});

const Icon = ({ name, className = "" }: { name: string; className?: string }) => (
  <span className={`material-symbols-outlined ${className}`}>{name}</span>
);

const SOURCES = ["all", "web", "email_survey", "google", "yelp", "instagram", "walk_in"] as const;
const SENTIMENTS = [
  "all",
  "very_positive",
  "positive",
  "neutral",
  "negative",
  "very_negative",
] as const;
const URGENCIES = ["all", "low", "medium", "high"] as const;
const STATUSES = ["all", "new", "reviewed", "responded", "archived"] as const;
const CHECKS = ["all", "held_back", "flagged_abuse"] as const;

function FeedbackPage() {
  const { data: shops } = useSuspenseQuery(myShopsQuery);
  const [selectedId, setSelectedId] = useState<string | null>(shops[0]?.id ?? null);
  const [source, setSource] = useState<string>("all");
  const [sentiment, setSentiment] = useState<string>("all");
  const [urgency, setUrgency] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [check, setCheck] = useState<string>("all");

  if (shops.length === 0) {
    return (
      <div className="min-h-screen bg-background text-on-background flex items-center justify-center px-4">
        <div className="max-w-md text-center flex flex-col gap-4">
          <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
            You don't have a shop yet
          </h1>
          <Link
            to="/onboarding/owner"
            className="mx-auto bg-primary text-on-primary font-label-md text-label-md px-6 py-3 rounded-lg font-bold hover:bg-primary/90 transition-all"
          >
            Set up your shop
          </Link>
        </div>
      </div>
    );
  }

  const selected = shops.find((s) => s.id === selectedId) ?? shops[0];

  return (
    <div className="bg-background text-on-background font-body-md min-h-screen">
      <PaymentTestModeBanner />
      <header className="border-b border-border-subtle bg-surface">
        <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="font-headline-md text-headline-md text-primary tracking-tight">
              The Standing Chair
            </Link>
            <nav className="hidden md:flex items-center gap-4 text-label-md">
              <Link to="/owner" className="text-on-surface-variant hover:text-on-surface">
                Dashboard
              </Link>
              <Link to="/owner/feedback" className="text-primary font-semibold">
                Feedback
              </Link>
              <Link to="/owner/support" className="text-on-surface-variant hover:text-on-surface">
                Support
              </Link>
              <Link to="/owner/subscribe" className="text-on-surface-variant hover:text-on-surface">
                Billing
              </Link>
            </nav>
          </div>
          <AccountNav />
        </div>
      </header>

      <main className="max-w-container-max mx-auto p-margin-mobile md:p-margin-desktop flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Feedback Intelligence
            </h1>
            <p className="text-on-surface-variant text-body-md mt-1">
              AI-powered insights for {selected.name}.
            </p>
          </div>
          {shops.length > 1 && (
            <select
              value={selected.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="bg-surface border border-border-subtle rounded-lg px-3 py-2 text-on-surface focus:border-primary focus:outline-none"
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <FeedbackContent
          shopId={selected.id}
          filters={{ source, sentiment, urgency, status, check }}
          setSource={setSource}
          setSentiment={setSentiment}
          setUrgency={setUrgency}
          setStatus={setStatus}
          setCheck={setCheck}
        />
      </main>
    </div>
  );
}

type Filters = {
  source: string;
  sentiment: string;
  urgency: string;
  status: string;
  check: string;
};

function FeedbackContent({
  shopId,
  filters,
  setSource,
  setSentiment,
  setUrgency,
  setStatus,
  setCheck,
}: {
  shopId: string;
  filters: Filters;
  setSource: (v: string) => void;
  setSentiment: (v: string) => void;
  setUrgency: (v: string) => void;
  setStatus: (v: string) => void;
  setCheck: (v: string) => void;
}) {
  const qc = useQueryClient();
  const queryKey = useMemo(
    () => ["owner", "feedback", shopId, filters] as const,
    [shopId, filters],
  );

  const { data } = useSuspenseQuery(
    queryOptions({
      queryKey,
      queryFn: () =>
        listFeedback({ data: { shopId, environment: getStripeEnvironment(), ...filters } }),
    }),
  );

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; status: "reviewed" | "responded" | "archived" }) =>
      updateFeedbackStatus({ data: vars }),
    onSuccess: (_r, vars) => {
      toast.success(`Marked as ${vars.status}.`);
      qc.invalidateQueries({ queryKey: ["owner", "feedback", shopId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const { aggregates, rows } = data;

  if (data.locked) {
    return <AnalyticsUpgradePanel shopId={shopId} />;
  }

  return (
    <>
      <section className="grid grid-cols-2 md:grid-cols-4 gap-gutter">
        <StatCard icon="reviews" label="Total feedback" value={String(aggregates.total)} />
        <StatCard
          icon="sentiment_satisfied"
          label="Avg sentiment"
          value={aggregates.avgSentiment === null ? "—" : aggregates.avgSentiment.toFixed(2)}
          tone={
            aggregates.avgSentiment === null
              ? "neutral"
              : aggregates.avgSentiment >= 0.25
                ? "good"
                : aggregates.avgSentiment <= -0.25
                  ? "bad"
                  : "neutral"
          }
        />
        <StatCard
          icon="thumb_down"
          label="Negative reviews"
          value={String(aggregates.negativeCount)}
          tone={aggregates.negativeCount > 0 ? "bad" : "neutral"}
        />
        <StatCard
          icon="priority_high"
          label="High urgency"
          value={String(aggregates.highUrgencyCount)}
          tone={aggregates.highUrgencyCount > 0 ? "bad" : "neutral"}
        />
      </section>

      <section className="bg-surface border border-border-subtle rounded-xl p-4 flex flex-wrap gap-3 items-end shadow-sm">
        <FilterSelect
          label="Source"
          value={filters.source}
          onChange={setSource}
          options={[...SOURCES]}
        />
        <FilterSelect
          label="Sentiment"
          value={filters.sentiment}
          onChange={setSentiment}
          options={[...SENTIMENTS]}
        />
        <FilterSelect
          label="Urgency"
          value={filters.urgency}
          onChange={setUrgency}
          options={[...URGENCIES]}
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={setStatus}
          options={[...STATUSES]}
        />
        <FilterSelect
          label="Review check"
          value={filters.check}
          onChange={setCheck}
          options={[...CHECKS]}
        />
      </section>

      <ShopReportPanel shopId={shopId} />

      {rows.length === 0 ? (
        <div className="bg-surface border border-border-subtle rounded-xl p-10 text-center">
          <Icon name="inbox" className="text-[32px] text-on-surface-variant" />
          <p className="text-on-surface-variant mt-2">No feedback matches these filters.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((row) => (
            <FeedbackCard
              key={row.id}
              row={row}
              onUpdateStatus={(next) => statusMutation.mutate({ id: row.id, status: next })}
              pending={statusMutation.isPending}
            />
          ))}
        </ul>
      )}

      <div className="flex justify-end">
        <ManageBillingButton shopId={shopId} />
      </div>
    </>
  );
}

function ShopReportPanel({ shopId }: { shopId: string }) {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(
    queryOptions({
      queryKey: ["owner", "feedback", "report", shopId],
      queryFn: () => getShopReport({ data: { shopId } }),
    }),
  );

  const regenerate = useMutation({
    mutationFn: () =>
      regenerateShopReport({ data: { shopId, environment: getStripeEnvironment() } }),
    onSuccess: () => {
      toast.success("Report refreshed.");
      qc.invalidateQueries({ queryKey: ["owner", "feedback", "report", shopId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const report = data.report;

  return (
    <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-headline-md text-[20px] font-semibold text-on-surface flex items-center gap-2">
            <Icon name="insights" className="text-[20px] text-primary" />
            Shop report
          </h2>
          <p className="text-on-surface-variant text-body-sm mt-1">
            {report
              ? `${report.feedback_count} review${report.feedback_count === 1 ? "" : "s"} · updated ${new Date(report.created_at).toLocaleDateString()}`
              : "Generated automatically once you have a few written reviews."}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => regenerate.mutate()}
          disabled={regenerate.isPending}
        >
          {regenerate.isPending ? "Analyzing…" : report ? "Refresh report" : "Generate report"}
        </Button>
      </div>

      {!report ? (
        <p className="text-on-surface-variant text-body-md">
          No report yet. Once at least 3 customers leave written feedback, you'll see a summary of
          what people praise, what they complain about, and what to improve.
        </p>
      ) : (
        <>
          {report.summary && <p className="text-on-surface text-body-md">{report.summary}</p>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter">
            <ThemeList
              icon="thumb_up"
              title="What people love"
              items={report.praise_themes.map((t) => `${t.theme} (${t.mentions})`)}
              tone="good"
            />
            <ThemeList
              icon="report"
              title="Common complaints"
              items={report.complaint_themes.map((t) => `${t.theme} (${t.mentions})`)}
              tone="bad"
            />
            <ThemeList
              icon="lightbulb"
              title="Suggested improvements"
              items={report.suggestions.map((s) => `${s.title} — ${s.detail}`)}
              tone="neutral"
            />
          </div>
        </>
      )}
    </section>
  );
}

function ThemeList({
  icon,
  title,
  items,
  tone,
}: {
  icon: string;
  title: string;
  items: string[];
  tone: "good" | "bad" | "neutral";
}) {
  const toneCls =
    tone === "good" ? "text-green-600" : tone === "bad" ? "text-destructive" : "text-primary";
  return (
    <div className="border border-border-subtle rounded-lg p-4">
      <h3 className={`font-label-md text-label-md flex items-center gap-1.5 mb-2 ${toneCls}`}>
        <Icon name={icon} className="text-[18px]" />
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-on-surface-variant text-body-sm">Nothing notable yet.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((item) => (
            <li key={item} className="text-on-surface text-body-sm flex gap-2">
              <span className="text-on-surface-variant">•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: string;
  label: string;
  value: string;
  tone?: "good" | "bad" | "neutral";
}) {
  const toneCls =
    tone === "good" ? "text-green-600" : tone === "bad" ? "text-destructive" : "text-on-surface";
  return (
    <div className="bg-surface border border-border-subtle rounded-xl p-5 flex flex-col gap-2 shadow-sm">
      <div className="flex items-center gap-2 text-on-surface-variant">
        <Icon name={icon} className="text-primary" />
        <span className="font-label-md text-label-md">{label}</span>
      </div>
      <span className={`font-headline-lg text-headline-lg ${toneCls}`}>{value}</span>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div className="flex flex-col gap-1 min-w-[140px]">
      <span className="text-label-sm text-on-surface-variant">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt} value={opt}>
              {opt === "all" ? "All" : humanize(opt)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function FeedbackCard({
  row,
  onUpdateStatus,
  pending,
}: {
  row: FeedbackRow;
  onUpdateStatus: (status: "reviewed" | "responded" | "archived") => void;
  pending: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const textHidden = hasHiddenText(row.abuse_categories) && !revealed;
  const showAuthenticity =
    row.is_quarantined || row.fraud_flags.length > 0 || row.ai_fraud_flags.length > 0;

  return (
    <li className="bg-surface border border-border-subtle rounded-xl p-5 shadow-sm flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-label-md text-on-surface font-semibold">
              {row.customer_name ?? "Anonymous"}
            </span>
            {row.source && (
              <Badge variant="outline" className="capitalize">
                {humanize(row.source)}
              </Badge>
            )}
            {row.rating !== null && <RatingStars rating={row.rating} />}
          </div>
          <span className="text-label-sm text-on-surface-variant">
            {formatDate(row.created_at)}
            {row.customer_email && <> · {row.customer_email}</>}
          </span>
        </div>
        <StatusBadge status={row.status} />
      </div>

      {showAuthenticity && <FraudNotice row={row} />}
      {row.abuse_categories.length > 0 && (
        <AbuseNotice row={row} textHidden={textHidden} onReveal={() => setRevealed(true)} />
      )}

      <div className="flex flex-wrap gap-2">
        {row.sentiment_label && (
          <Badge className={sentimentBadgeCls(row.sentiment_label)}>
            {humanize(row.sentiment_label)}
            {row.sentiment_score !== null && ` · ${Number(row.sentiment_score).toFixed(2)}`}
          </Badge>
        )}
        {row.emotion && <Badge variant="secondary">{humanize(row.emotion)}</Badge>}
        {row.urgency && (
          <Badge className={urgencyBadgeCls(row.urgency)}>{humanize(row.urgency)} urgency</Badge>
        )}
      </div>

      {row.summary && !textHidden && (
        <p className="text-on-surface text-body-md">
          <span className="text-on-surface-variant font-semibold">Summary: </span>
          {row.summary}
        </p>
      )}

      {expanded && (
        <div className="flex flex-col gap-3 border-t border-border-subtle pt-3">
          {row.message && !textHidden && (
            <div>
              <p className="text-label-sm text-on-surface-variant mb-1">Full message</p>
              <p className="text-body-md text-on-surface whitespace-pre-wrap">{row.message}</p>
            </div>
          )}
          {row.explanation && (
            <div>
              <p className="text-label-sm text-on-surface-variant mb-1">AI explanation</p>
              <p className="text-body-md text-on-surface">{row.explanation}</p>
            </div>
          )}
          {row.key_phrases.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {row.key_phrases.map((phrase) => (
                <Badge key={phrase} variant="outline">
                  {phrase}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {row.recommended_response && (
        <div className="bg-background border border-border-subtle rounded-lg p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-label-sm text-on-surface-variant font-semibold">
              Recommended response
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(row.recommended_response ?? "");
                toast.success("Copied to clipboard.");
              }}
              className="text-label-sm text-primary hover:underline"
            >
              Copy
            </button>
          </div>
          <p className="text-body-md text-on-surface">{row.recommended_response}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 justify-between">
        <button
          type="button"
          className="text-label-sm text-primary hover:underline"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Hide details" : "Show details"}
        </button>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={pending || row.status === "reviewed"}
            onClick={() => onUpdateStatus("reviewed")}
          >
            Mark reviewed
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending || row.status === "responded"}
            onClick={() => onUpdateStatus("responded")}
          >
            Mark responded
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending || row.status === "archived"}
            onClick={() => onUpdateStatus("archived")}
          >
            Archive
          </Button>
        </div>
      </div>
    </li>
  );
}

function RatingStars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center text-amber-500" aria-label={`${rating} out of 5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className="material-symbols-outlined text-[16px]">
          {i < rating ? "star" : "star_outline"}
        </span>
      ))}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "new"
      ? "bg-blue-100 text-blue-800"
      : status === "reviewed"
        ? "bg-amber-100 text-amber-800"
        : status === "responded"
          ? "bg-green-100 text-green-800"
          : "bg-gray-200 text-gray-700";
  return <Badge className={`${cls} border-transparent capitalize`}>{humanize(status)}</Badge>;
}

function sentimentBadgeCls(label: string) {
  switch (label) {
    case "very_positive":
      return "bg-green-200 text-green-900 border-transparent";
    case "positive":
      return "bg-green-100 text-green-800 border-transparent";
    case "neutral":
      return "bg-gray-200 text-gray-800 border-transparent";
    case "negative":
      return "bg-orange-200 text-orange-900 border-transparent";
    case "very_negative":
      return "bg-red-200 text-red-900 border-transparent";
    default:
      return "bg-gray-100 text-gray-700 border-transparent";
  }
}

function urgencyBadgeCls(urgency: string) {
  switch (urgency) {
    case "high":
      return "bg-red-100 text-red-800 border-transparent";
    case "medium":
      return "bg-amber-100 text-amber-800 border-transparent";
    default:
      return "bg-gray-100 text-gray-700 border-transparent";
  }
}

function humanize(v: string) {
  return v.replace(/_/g, " ");
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const FRAUD_LABELS: Record<string, string> = {
  unverified_customer: "Not linked to a verified client",
  no_completed_visit: "No completed visit found",
  duplicate_text: "Same text as another review",
  review_burst: "Many reviews from one client this week",
  contains_link: "Contains a link",
  all_caps: "Written in all caps",
  low_effort_negative: "Low rating with almost no detail",
  spam_promo: "AI: advertising or spam",
  wrong_business: "AI: describes a different business",
  generic_template: "AI: generic template text",
  competitor_attack: "AI: reads like an attack, not a visit",
  incentivized: "AI: mentions a reward for reviewing",
  gibberish: "AI: no meaningful content",
};

const ABUSE_LABELS: Record<string, string> = {
  harassment: "Harassment or insults",
  threat: "Threat or intimidation",
  hate: "Hateful language",
  sexual: "Sexual content",
  self_harm: "Customer may be at risk of self-harm",
  pii_exposed: "Shares private contact details",
  prompt_injection: "Tries to instruct the AI",
};

function AbuseNotice({
  row,
  textHidden,
  onReveal,
}: {
  row: FeedbackRow;
  textHidden: boolean;
  onReveal: () => void;
}) {
  const high = row.abuse_severity === "high";
  return (
    <div
      className={`rounded-lg border p-3 flex flex-wrap items-start justify-between gap-3 ${
        high ? "border-error bg-error/5" : "border-border-subtle bg-surface-container"
      }`}
    >
      <div className="flex flex-col gap-1">
        <span className={`font-label-md font-semibold ${high ? "text-error" : "text-on-surface"}`}>
          Content warning
        </span>
        <ul className="text-label-sm text-on-surface-variant list-disc pl-4">
          {row.abuse_categories.map((c) => (
            <li key={c}>{ABUSE_LABELS[c] ?? humanize(c)}</li>
          ))}
        </ul>
        <span className="text-label-sm text-on-surface-variant">
          Still counted in your scores.
          {row.recommended_response === null &&
            " No reply was drafted; respond personally if needed."}
        </span>
      </div>
      {textHidden && (
        <Button size="sm" variant="outline" onClick={onReveal}>
          Show anyway
        </Button>
      )}
    </div>
  );
}

function FraudNotice({ row }: { row: FeedbackRow }) {
  const qc = useQueryClient();
  const toggle = useServerFn(setFeedbackQuarantine);
  const m = useMutation({
    mutationFn: () => toggle({ data: { id: row.id, quarantined: !row.is_quarantined } }),
    onSuccess: () => {
      toast.success(row.is_quarantined ? "Review released into your scores." : "Review held back.");
      qc.invalidateQueries({ queryKey: ["owner", "feedback"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div
      className={`rounded-lg border p-3 flex flex-wrap items-start justify-between gap-3 ${
        row.is_quarantined ? "border-error bg-error/5" : "border-border-subtle bg-surface-container"
      }`}
    >
      <div className="flex flex-col gap-1">
        <span
          className={`font-label-md font-semibold ${row.is_quarantined ? "text-error" : "text-on-surface"}`}
        >
          {row.is_quarantined ? "Held back as possibly fake" : "Authenticity check"} · rules{" "}
          {row.fraud_score}/100
          {row.ai_fraud_score !== null && <> · AI {row.ai_fraud_score}/100</>}
        </span>
        <ul className="text-label-sm text-on-surface-variant list-disc pl-4">
          {[...row.fraud_flags, ...row.ai_fraud_flags].map((f) => (
            <li key={f}>{FRAUD_LABELS[f] ?? f}</li>
          ))}
        </ul>
        {row.moderation_reason && row.ai_fraud_flags.length > 0 && (
          <span className="text-label-sm text-on-surface-variant">{row.moderation_reason}</span>
        )}
      </div>
      <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate()}>
        {row.is_quarantined ? "Looks genuine — release" : "Hold back"}
      </Button>
    </div>
  );
}
