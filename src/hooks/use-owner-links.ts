import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

const OWNER_LINKS = [
  { to: "/owner", label: "Dashboard", icon: "dashboard" },
  { to: "/owner/analytics", label: "Analytics", icon: "bar_chart" },
  { to: "/owner/feedback", label: "Feedback", icon: "reviews" },
  { to: "/owner/subscribe", label: "Billing", icon: "credit_card" },
  { to: "/owner/contact", label: "Contact", icon: "contact_support" },
] as const;

const STAFF_LINKS = [
  { to: "/owner/support", label: "Support", icon: "inbox" },
  { to: "/owner/diagnostics", label: "Diagnostics", icon: "monitor_heart" },
] as const;

/**
 * The owner pages this person can open. Support and Diagnostics are for platform staff. Hiding them
 * is for display only: the server checks who is asking.
 */
export function useOwnerLinks() {
  const { data: isStaff } = useQuery({
    queryKey: ["is-platform-staff"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_admin");
      if (error) return false;
      return data === true;
    },
    staleTime: 5 * 60 * 1000,
  });
  return isStaff ? [...OWNER_LINKS, ...STAFF_LINKS] : OWNER_LINKS;
}
