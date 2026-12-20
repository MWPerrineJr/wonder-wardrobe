import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { isAuthApiError, isAuthSessionMissingError } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/** True when the server refused this login, as opposed to being unreachable or busy. */
function isLoginRejected(error: unknown): boolean {
  return isAuthApiError(error) && (error.status === 401 || error.status === 403);
}

export const Route = createFileRoute("/_authenticated")({
  staticData: { sitemap: "exclude-subtree" },
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (data.user) return { user: data.user };

    if (isLoginRejected(error)) {
      // Forget the dead login, or /auth says "already signed in" and hides the form.
      await supabase.auth.signOut({ scope: "local" });
    } else if (error && !isAuthSessionMissingError(error)) {
      // An outage says nothing about the login, so offer "Try again" instead of /auth.
      throw error;
    }

    // Leave the hash out: after Google sign-in it can hold login tokens.
    throw redirect({ to: "/auth", search: { next: location.pathname + location.searchStr } });
  },
  component: () => <Outlet />,
});
