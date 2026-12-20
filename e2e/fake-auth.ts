import type { Page } from "@playwright/test";

import { FAKE_BACKEND_PATTERN } from "./fake-backend";

export const TEST_EMAIL = "test@example.com";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

const testUser = {
  id: "11111111-1111-4111-8111-111111111111",
  aud: "authenticated",
  role: "authenticated",
  email: TEST_EMAIL,
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};

function encodeJwtPart(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function testSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const claims = { sub: testUser.id, exp: expiresAt, role: "authenticated", email: TEST_EMAIL };
  return {
    access_token: `${encodeJwtPart({ alg: "HS256", typ: "JWT" })}.${encodeJwtPart(claims)}.c2ln`,
    refresh_token: "test-refresh-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    user: testUser,
  };
}

/** How the login service answers "is this login still good?". */
export type UserCheck = "accepted" | "deleted" | "unavailable";

/** Stands in for the login service so redirects can be tested without real accounts. */
export async function fakeAuth(page: Page) {
  let userCheck: UserCheck = "accepted";

  await page.route(FAKE_BACKEND_PATTERN, async (route) => {
    const url = route.request().url();
    const respond = (status: number, json: unknown) =>
      route.fulfill({ status, headers: CORS_HEADERS, json });

    if (route.request().method() === "OPTIONS") return respond(200, {});
    if (url.includes("/auth/v1/token")) return respond(200, testSession());
    if (url.includes("/auth/v1/user")) {
      if (userCheck === "deleted") {
        return respond(403, { code: "user_not_found", message: "User not found" });
      }
      if (userCheck === "unavailable") return respond(503, { message: "Service unavailable" });
      return respond(200, testUser);
    }
    return respond(200, []);
  });

  return {
    setUserCheck(next: UserCheck) {
      userCheck = next;
    },
  };
}

export async function submitSignIn(page: Page) {
  await page.getByPlaceholder("you@example.com").fill(TEST_EMAIL);
  await page.getByPlaceholder("••••••••").fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
