import { analyzeShopReport } from "./feedback-analysis.server";
import { FEEDBACK_MODEL } from "./ai.server";
import { hasHiddenText } from "./feedback-moderation";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

const WINDOW_DAYS = 90;
const MIN_ROWS = 3;

/**
 * Build (or refresh) the rolling AI report for one shop. Returns
 * `{ built: false }` when there is nothing new worth spending a call on.
 */
export async function buildShopReport(
  admin: Admin,
  apiKey: string,
  shopId: string,
  options: { force?: boolean; onSpend?: () => Promise<boolean> } = {},
) {
  const windowStart = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const { data: rows, error } = await admin
    .from("customer_feedback")
    .select("rating, message, source, created_at, abuse_categories")
    .eq("shop_id", shopId)
    .eq("is_quarantined", false)
    .gte("created_at", windowStart.toISOString())
    .not("message", "is", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  // Abusive text stays out of the report so it is never quoted back as evidence;
  // its rating still counts in the shop's scores.
  const reviews = (rows ?? []).filter((r) => !hasHiddenText(r.abuse_categories ?? []));
  if (reviews.length < MIN_ROWS) return { built: false as const, reason: "not_enough_feedback" };

  const { data: latest } = await admin
    .from("feedback_reports")
    .select("created_at, feedback_count")
    .eq("shop_id", shopId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!options.force && latest && latest.feedback_count >= reviews.length) {
    return { built: false as const, reason: "no_new_feedback" };
  }

  if (options.onSpend && !(await options.onSpend())) {
    return { built: false as const, reason: "capped" };
  }

  const report = await analyzeShopReport(apiKey, reviews);

  const { data: scored } = await admin
    .from("customer_feedback")
    .select("sentiment_score")
    .eq("shop_id", shopId)
    .eq("is_quarantined", false)
    .gte("created_at", windowStart.toISOString())
    .not("sentiment_score", "is", null);
  const scores = (scored ?? []).map((r) => Number(r.sentiment_score));
  const overall =
    scores.length > 0
      ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2))
      : null;

  const { data: saved, error: insErr } = await admin
    .from("feedback_reports")
    .insert({
      shop_id: shopId,
      window_start: windowStart.toISOString(),
      window_end: new Date().toISOString(),
      overall_sentiment: overall,
      summary: report.summary,
      praise_themes: report.praise_themes,
      complaint_themes: report.complaint_themes,
      suggestions: report.suggestions,
      model: FEEDBACK_MODEL,
      feedback_count: reviews.length,
    })
    .select("id, created_at")
    .single();
  if (insErr) throw new Error(insErr.message);

  return { built: true as const, report: saved };
}
