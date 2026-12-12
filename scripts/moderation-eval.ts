// Score the AI moderation prompt against synthetic feedback with known answers.
// Each case is one model call. Run: bun scripts/moderation-eval.ts [limit]
// Provider: EVAL_PROVIDER=lovable (default, needs LOVABLE_API_KEY, the production model),
// ollama (local, free) or openai (needs OPENAI_API_KEY). EVAL_MODEL overrides the model id.
// Results from ollama/openai only approximate production, which uses FEEDBACK_MODEL via Lovable.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

import { FEEDBACK_MODEL } from "../src/lib/ai.server";
import { analyzeReview } from "../src/lib/feedback-analysis.server";
import { AI_QUARANTINE_SCORE } from "../src/lib/feedback-moderation";

type EvalCase = { rating: number; message: string; fake: boolean; abuse: string[] };

const FIXTURE_PATH = join(import.meta.dir, "fixtures", "moderation-eval.json");
const OLLAMA_URL = "http://localhost:11434/v1";
const OPENAI_URL = "https://api.openai.com/v1";
const DEFAULT_OLLAMA_MODEL = "qwen3.5:4b";

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function pickModel() {
  const provider = process.env["EVAL_PROVIDER"] ?? "lovable";
  const modelId = process.env["EVAL_MODEL"];
  if (provider === "lovable")
    return { apiKey: requireEnv("LOVABLE_API_KEY"), label: FEEDBACK_MODEL };
  if (provider === "ollama") {
    const id = modelId ?? DEFAULT_OLLAMA_MODEL;
    const ollama = createOpenAICompatible({
      name: "ollama",
      baseURL: OLLAMA_URL,
      supportsStructuredOutputs: true,
    });
    return { apiKey: "", model: ollama(id), label: `ollama/${id}` };
  }
  if (provider === "openai") {
    const id = modelId ?? FEEDBACK_MODEL.replace(/^openai\//, "");
    const openai = createOpenAICompatible({
      name: "openai",
      baseURL: OPENAI_URL,
      apiKey: requireEnv("OPENAI_API_KEY"),
      supportsStructuredOutputs: true,
    });
    return { apiKey: "", model: openai(id), label: `openai/${id}` };
  }
  throw new Error(`Unknown EVAL_PROVIDER: ${provider}`);
}

const { apiKey, model, label } = pickModel();
console.log(`Model: ${label}`);

const cases = (JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as EvalCase[]).slice(
  0,
  Number(process.argv[2]) || undefined,
);

let passed = 0;
for (const [index, testCase] of cases.entries()) {
  const { review, moderation } = await analyzeReview(
    apiKey,
    {
      rating: testCase.rating,
      source: "email_survey",
      message: testCase.message,
    },
    model,
  );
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
