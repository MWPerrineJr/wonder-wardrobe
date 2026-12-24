import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SiteBrand } from "@/components/site-brand";
import { ThemeMenu } from "@/components/theme-menu";
import {
  LEGAL_EMAIL,
  LEGAL_ENTITY,
  LEGAL_MAILING_ADDRESS,
  POLICIES_LAST_UPDATED,
} from "@/lib/legal";

export const LEGAL_LINKS = [
  { to: "/terms", label: "Terms of Service" },
  { to: "/privacy", label: "Privacy Policy" },
  { to: "/cancellation", label: "Cancellation Policy" },
] as const;

/** Footer links to the three policies, styled by the caller. */
export function LegalLinks({ className }: { className: string }) {
  return (
    <>
      {LEGAL_LINKS.map((link) => (
        <Link key={link.to} to={link.to} className={className}>
          {link.label}
        </Link>
      ))}
    </>
  );
}

/** Email, plus the mailing address once one is set in src/lib/legal.ts. */
export function LegalContact() {
  return (
    <>
      Email{" "}
      <a className="text-primary underline" href={`mailto:${LEGAL_EMAIL}`}>
        {LEGAL_EMAIL}
      </a>
      {LEGAL_MAILING_ADDRESS ? ` or write to ${LEGAL_ENTITY}, ${LEGAL_MAILING_ADDRESS}` : ""}
    </>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-headline-md text-[20px] text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

// Arbitrary-variant styles stand in for a typography plugin, which this project does not use.
const ARTICLE_STYLES =
  "flex flex-col gap-8 text-body-md text-on-surface-variant [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1 [&_strong]:text-on-surface";

export function LegalPage({
  title,
  summary,
  children,
}: {
  title: string;
  summary: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-background min-h-screen flex flex-col text-on-background">
      <header className="w-full border-b border-border-subtle">
        <div className="flex items-center justify-between px-margin-mobile md:px-margin-desktop h-16 max-w-container-max mx-auto w-full">
          <SiteBrand />
          <ThemeMenu />
        </div>
      </header>

      <main className="flex-grow w-full max-w-3xl mx-auto px-margin-mobile md:px-0 py-12">
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile md:font-headline-lg md:text-headline-lg text-on-surface">
          {title}
        </h1>
        <p className="text-label-sm text-on-surface-variant mt-2">
          Last updated {POLICIES_LAST_UPDATED}
        </p>
        <div className="mt-6 rounded-xl border border-border-subtle bg-surface p-5 text-body-md text-on-surface">
          {summary}
        </div>
        <article className={`mt-10 ${ARTICLE_STYLES}`}>{children}</article>
      </main>

      <footer className="w-full border-t border-border-subtle py-8">
        <nav className="max-w-container-max mx-auto w-full px-margin-mobile md:px-margin-desktop flex flex-wrap justify-center gap-6">
          <LegalLinks className="text-on-surface-variant hover:text-primary text-label-md" />
          <Link to="/" className="text-on-surface-variant hover:text-primary text-label-md">
            Home
          </Link>
        </nav>
      </footer>
    </div>
  );
}
