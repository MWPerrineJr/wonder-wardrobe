/** The rules for inviting a booth renter (spec R36). No path aliases, so Node's test runner can import it. */
const DAY_MS = 24 * 60 * 60 * 1000;
const INVITE_DAYS = 14;
export const MAX_OPEN_INVITES = 20;

export type InviteState = "open" | "used" | "expired" | "unknown";

/** A cancelled invite and a guessed one read the same, so a guess learns nothing. */
export const INVITE_PROBLEMS: Record<Exclude<InviteState, "open">, string> = {
  used: "This invite has already been used. Ask the shop for a new one.",
  expired: "This invite has expired. Ask the shop for a new one.",
  unknown: "This invite doesn't work. Ask the shop for a new one.",
};

export function inviteExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITE_DAYS * DAY_MS);
}

export function inviteState(
  invite: { accepted_at: string | null; expires_at: string } | null,
  now: Date,
): InviteState {
  if (!invite) return "unknown";
  if (invite.accepted_at) return "used";
  return new Date(invite.expires_at) > now ? "open" : "expired";
}

/** Whole days left, counting a part of a day as one; 0 once it has expired. */
export function inviteDaysLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / DAY_MS));
}
