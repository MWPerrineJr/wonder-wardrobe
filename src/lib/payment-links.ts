/** A shop's own Cash App, Venmo, PayPal and Square links (spec R37). */
import type { PaymentMethod } from "./sale-totals.ts";

export type PaymentApp = Extract<PaymentMethod, "cash_app" | "venmo" | "paypal" | "square">;
export type PaymentLinks = Partial<Record<PaymentApp, string>>;

export const PAYMENT_APPS: { app: PaymentApp; name: string; placeholder: string }[] = [
  { app: "cash_app", name: "Cash App", placeholder: "$yourcashtag" },
  { app: "venmo", name: "Venmo", placeholder: "@your-venmo" },
  { app: "paypal", name: "PayPal", placeholder: "paypal.me/yourname" },
  { app: "square", name: "Square", placeholder: "https://square.link/u/…" },
];

export const MAX_LINK_LENGTH = 300;
const ACCOUNT_NAME = /^[A-Za-z0-9._-]{1,60}$/;

/**
 * Turns what the owner typed into the link to save, or null for an empty box. Clients are sent
 * money's way by it, so only the company's own address is accepted, and for an account name the
 * link is built again from the name alone.
 */
export function normalizePaymentLink(app: PaymentApp, typed: string): string | null {
  const value = typed.trim();
  if (!value) return null;
  if (value.length > MAX_LINK_LENGTH) throw new Error("That link is too long.");
  if (app === "square") return squareLink(value);
  const account = value.includes("/")
    ? accountInLink(app, webAddress(app, value))
    : value.replace(/^[$@]/, "");
  if (!account || !ACCOUNT_NAME.test(account)) throw new Error(HOW_TO_FIX[app]);
  return ACCOUNT_ADDRESS[app] + account;
}

type AccountApp = Exclude<PaymentApp, "square">;

const ACCOUNT_ADDRESS: Record<AccountApp, string> = {
  cash_app: "https://cash.app/$",
  venmo: "https://venmo.com/",
  paypal: "https://paypal.me/",
};

const HOW_TO_FIX: Record<AccountApp, string> = {
  cash_app: "Use your $Cashtag, such as $thecut.",
  venmo: "Use your Venmo name, such as @the-cut.",
  paypal: "Use your PayPal.Me link, such as paypal.me/thecut.",
};

const HOSTS: Record<PaymentApp, string[]> = {
  cash_app: ["cash.app"],
  venmo: ["venmo.com"],
  paypal: ["paypal.me", "paypal.com"],
  square: ["square.link", "squareup.com"],
};
/** Every Square seller's own checkout page is under this one. */
const SQUARE_SITES = ".square.site";

/** Venmo pages that aren't an account. */
const VENMO_PAGES = new Set(["code", "u"]);

function webAddress(app: PaymentApp, value: string): URL {
  const name = PAYMENT_APPS.find((a) => a.app === app)!.name;
  const notTheirs = new Error(`That link isn't a ${name} address.`);
  const secure = /^https?:\/\//i.test(value)
    ? value.replace(/^http:/i, "https:")
    : `https://${value}`;
  let url: URL;
  try {
    url = new URL(secure);
  } catch {
    throw notTheirs;
  }
  const host = url.hostname.replace(/^www\./, "");
  const isTheirs = HOSTS[app].includes(host) || (app === "square" && host.endsWith(SQUARE_SITES));
  if (!isTheirs || url.username || url.password || url.port) throw notTheirs;
  return url;
}

/** Only the account's name: an amount or note in a pasted link would be wrong for the next client. */
function accountInLink(app: AccountApp, url: URL): string | undefined {
  const [first, second] = url.pathname.split("/").filter(Boolean);
  if (app === "cash_app") return first?.startsWith("$") ? first.slice(1) : undefined;
  if (app === "venmo") {
    if (first === "u") return second;
    return first && VENMO_PAGES.has(first) ? undefined : first;
  }
  if (url.hostname.endsWith("paypal.me")) return first;
  return first === "paypalme" ? second : undefined;
}

function squareLink(value: string): string {
  if (!value.includes("/")) throw new Error("Paste the payment link from your Square Dashboard.");
  const url = webAddress("square", value);
  if (url.pathname === "/") throw new Error("Paste the payment link from your Square Dashboard.");
  return url.href;
}

/** Cash App opened at $0 when a link carried an amount (tried 2026-12-31); Square's can't carry one. */
export function clientTypesAmount(app: PaymentApp): boolean {
  return app === "cash_app" || app === "square";
}

/** The link in the QR code, asking for the amount where the company's links can. */
export function paymentLinkFor(app: PaymentApp, link: string, amountCents: number): string {
  const amount = (amountCents / 100).toFixed(2);
  if (app === "paypal") return `${link}/${amount}USD`;
  if (app === "venmo") return `${link}?txn=pay&amount=${amount}`;
  return link;
}

/** Who gets the money, as the client sees it in that app. */
export function payTo(app: PaymentApp, link: string): string {
  const { host, pathname } = new URL(link);
  if (app === "cash_app") return pathname.slice(1);
  if (app === "venmo") return `@${pathname.slice(1)}`;
  return host + pathname;
}
