import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { defineConfig, devices } from "@playwright/test";

import { stackSettings } from "./scripts/e2e-stack.mjs";

/**
 * Full journeys against a real local database. Start it first: npm run e2e:stack
 */
const APP_URL = "http://127.0.0.1:4174";
const STRIPE_LOG = join(import.meta.dirname, ".e2e", "stripe-calls.jsonl");
const AI_LOG = join(import.meta.dirname, ".e2e", "ai-calls.jsonl");
const FAULTS = join(import.meta.dirname, ".e2e", "faults.txt");
const stack = stackSettings();

const testEnv: Record<string, string> = {
  PAYMENTS_ENV: "sandbox",
  VITE_PAYMENTS_ENV: "sandbox",
  VITE_PAYMENTS_CLIENT_TOKEN: "pk_test_placeholder",
  STRIPE_SANDBOX_API_KEY: "e2e_stripe_connection",
  PAYMENTS_SANDBOX_WEBHOOK_SECRET: "e2e_webhook_secret",
  LOVABLE_API_KEY: "e2e_lovable_api_key",
  OPENAI_API_KEY: "e2e_openai_api_key",
  JOB_SECRET: "e2e-job-secret-must-be-at-least-32-chars",
  APP_URL,
  VITE_SUPABASE_URL: stack.apiUrl,
  VITE_SUPABASE_PUBLISHABLE_KEY: stack.publishableKey,
  VITE_SUPABASE_PROJECT_ID: "wonder-wardrobe-e2e",
  SUPABASE_URL: stack.apiUrl,
  SUPABASE_PUBLISHABLE_KEY: stack.publishableKey,
  SUPABASE_SERVICE_ROLE_KEY: stack.serviceRoleKey,
  SUPABASE_PROJECT_ID: "wonder-wardrobe-e2e",
  E2E_STRIPE_LOG: STRIPE_LOG,
  E2E_AI_LOG: AI_LOG,
  E2E_FAULTS: FAULTS,
};

// The tests run in this process's environment; the app gets its own copy below.
Object.assign(process.env, testEnv);
if (!process.env["TEST_WORKER_INDEX"]) {
  mkdirSync(join(import.meta.dirname, ".e2e"), { recursive: true });
  writeFileSync(STRIPE_LOG, "");
  writeFileSync(AI_LOG, "");
  writeFileSync(FAULTS, "");
}

export default defineConfig({
  testDir: "e2e/full",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: APP_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 4174 --strictPort",
    url: `${APP_URL}/auth`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...testEnv,
      NODE_OPTIONS: `--import ${join(import.meta.dirname, "e2e/full/fake-stripe.mjs")}`,
    },
  },
});
