import { PREVIEW_HOST } from "./payments-mode.ts";

/** Canonical public origin used for shareable links, QR codes, calendar UIDs, and embeds.
 *  In local development we fall back to the actual window origin so links still work.
 */
export const CANONICAL_ORIGIN = "https://thestandingchair.com";

export function getPublicOrigin(): string {
  if (typeof window === "undefined") return CANONICAL_ORIGIN;
  return shopOriginFrom(window.location.origin, false);
}

/** Where a shop's own pages open. A test shop's are shown in the preview only (spec R28). */
export function getShopOrigin(isTestShop: boolean): string {
  return shopOriginFrom(window.location.origin, isTestShop);
}

export function shopOriginFrom(pageOrigin: string, isTestShop: boolean): string {
  if (pageOrigin.includes("localhost") || pageOrigin.includes("127.0.0.1")) return pageOrigin;
  return isTestShop ? `https://${PREVIEW_HOST}` : CANONICAL_ORIGIN;
}
