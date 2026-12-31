import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { useShopData } from "@/hooks/use-shop-data";

/** Where the sample shop shows the same. It has no page for its team. */
const DEMO_PARTS = { sales: "profit", clients: "clients", team: null } as const;

/** A link to part of the owner's dashboard, or in the demo, to the same part of the sample shop. */
export function OwnerLink({
  search,
  opens,
  className,
  children,
}: {
  search: { tab: "team" | "clients" | "sales"; view?: "month"; shop: string };
  /** As in "this opens your clients". */
  opens: string;
  className: string;
  children: ReactNode;
}) {
  const { isSample } = useShopData();
  if (!isSample) {
    return (
      <Link to="/owner" search={search} className={className}>
        {children}
      </Link>
    );
  }
  const part = DEMO_PARTS[search.tab];
  if (part) {
    return (
      <Link to="/demo" search={true} hash={part} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      onClick={() => toast(`In your own shop, this opens ${opens}.`)}
    >
      {children}
    </button>
  );
}
