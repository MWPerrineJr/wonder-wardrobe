import { Link } from "@tanstack/react-router";

import { AccountNav } from "@/components/account-nav";
import { useOwnerLinks } from "@/hooks/use-owner-links";

/** The top bar of the owner pages. On a phone its links are in the account menu. */
export function OwnerHeader() {
  const links = useOwnerLinks();
  return (
    <header className="border-b border-border-subtle bg-surface">
      <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-6">
          <Link
            to="/"
            className="shrink-0 font-headline-md text-headline-md text-primary tracking-tight"
          >
            The Standing Chair
          </Link>
          <nav className="hidden md:flex flex-wrap items-center gap-x-4 gap-y-2 text-label-md">
            {links.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true, includeSearch: false }}
                activeProps={{ className: "text-primary font-semibold" }}
                inactiveProps={{ className: "text-on-surface-variant hover:text-on-surface" }}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <AccountNav ownerPages />
      </div>
    </header>
  );
}
