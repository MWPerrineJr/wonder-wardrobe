import assert from "node:assert/strict";
import { test } from "node:test";

import { INVITE_PROBLEMS, inviteDaysLeft, inviteExpiry, inviteState } from "./booth-links.ts";

const NOW = new Date("2026-03-01T12:00:00Z");
const open = { accepted_at: null, expires_at: "2026-03-02T12:00:00Z" };

test("an invite lasts 14 days", () => {
  assert.equal(inviteExpiry(NOW).toISOString(), "2026-03-15T12:00:00.000Z");
});

test("an invite is open until the moment it expires", () => {
  assert.equal(inviteState(open, NOW), "open");
  assert.equal(inviteState({ ...open, expires_at: NOW.toISOString() }, NOW), "expired");
});

test("an accepted invite is used, also after the date it would have expired", () => {
  const accepted = { ...open, accepted_at: "2026-02-20T12:00:00Z" };
  assert.equal(inviteState(accepted, NOW), "used");
  assert.equal(inviteState({ ...accepted, expires_at: "2026-02-25T12:00:00Z" }, NOW), "used");
});

test("a cancelled invite and a guessed one read the same", () => {
  assert.equal(inviteState(null, NOW), "unknown");
});

test("every invite that can't be accepted says why and what to do", () => {
  assert.match(INVITE_PROBLEMS.used, /already been used.*new one/);
  assert.match(INVITE_PROBLEMS.expired, /expired.*new one/);
  assert.match(INVITE_PROBLEMS.unknown, /doesn't work.*new one/);
});

test("days left count a part of a day as one, and stop at 0", () => {
  assert.equal(inviteDaysLeft(inviteExpiry(NOW).toISOString(), NOW), 14);
  assert.equal(inviteDaysLeft("2026-03-01T12:01:00Z", NOW), 1);
  assert.equal(inviteDaysLeft("2026-02-01T12:00:00Z", NOW), 0);
});
