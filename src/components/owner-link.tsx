import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { useShopData } from "@/hooks/use-shop-data";

/** A link to part of the owner's dashboard. The sample shop has none, so there it says what opens. */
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
