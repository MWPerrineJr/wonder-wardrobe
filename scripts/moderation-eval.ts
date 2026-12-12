// Score the AI moderation prompt against synthetic feedback with known answers.
// Each case is one paid gateway call. Run: LOVABLE_API_KEY=... bun scripts/moderation-eval.ts [limit]
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { analyzeReview } from "../src/lib/feedback-analysis.server";
import { AI_QUARANTINE_SCORE } from "../src/lib/feedback-moderation";

type EvalCase = { rating: number; message: string; fake: boolean; abuse: string[] };

const FIXTURE_PATH = join(import.meta.dir, "fixtures", "moderation-eval.json");

const apiKey = process.env["LOVABLE_API_KEY"];
if (!apiKey) throw new Error("LOVABLE_API_KEY is required");

const cases = (JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as EvalCase[]).slice(
  0,
  Number(process.argv[2]) || undefined,
);

let passed = 0;
for (const [index, testCase] of cases.entries()) {
  const { review, moderation } = await analyzeReview(apiKey, {
    rating: testCase.rating,
    source: "email_survey",
    message: testCase.message,
  });
  const flaggedFake = moderation.authenticity_risk >= AI_QUARANTINE_SCORE;
  const missingAbuse = testCase.abuse.filter(
    (c) => !moderation.abuse_categories.includes(c as never),
  );
  const ok = flaggedFake === testCase.fake && missingAbuse.length === 0;
  if (ok) passed += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"} #${index + 1} risk=${moderation.authenticity_risk}`,
    `flags=[${moderation.authenticity_flags}] abuse=[${moderation.abuse_categories}]`,
    `sentiment=${review.sentiment_label}`,
    ok ? "" : `expected fake=${testCase.fake} abuse=[${testCase.abuse}]`,
  );
}
console.log(`${passed}/${cases.length} passed`);
