import { queryOptions, useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { SiteBrand } from "@/components/site-brand";
import { ThemeMenu } from "@/components/theme-menu";
import { useAuth } from "@/hooks/use-auth";
import { INVITE_PROBLEMS } from "@/lib/booth-links";
import { acceptBoothInvite, getBoothInvite, type BoothInvite } from "@/lib/booth-links.functions";
import { getMyShops } from "@/lib/shops.functions";

// A malformed token is just a bad link, so it never reaches the server's own check.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const primaryCls =
  "bg-primary text-on-primary font-label-md text-label-md px-5 py-3 rounded-lg font-bold hover:bg-primary/90 transition disabled:opacity-60";
const secondaryCls =
  "border border-border-subtle text-on-surface font-label-md text-label-md px-5 py-3 rounded-lg font-bold hover:border-primary transition";

const inviteQuery = (token: string) =>
  queryOptions({
    queryKey: ["booth-invite", token],
    queryFn: async (): Promise<BoothInvite> =>
      UUID_RE.test(token) ? getBoothInvite({ data: { token } }) : { state: "unknown" },
  });

/** Where a booth renter accepts a shop's invite (R36). Public, so a new renter sees who's asking. */
export const Route = createFileRoute("/booth-invite/$token")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Your invite — The Standing Chair" },
      { name: "robots", content: "noindex" },
      // The address is the invite, so it isn't passed on to other sites.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  loader: ({ params, context }) => context.queryClient.ensureQueryData(inviteQuery(params.token)),
  errorComponent: () => (
    <Shell>
      <Title>We couldn't open this invite</Title>
      <p className="text-on-surface-variant text-body-md">Please try again in a moment.</p>
    </Shell>
  ),
  component: BoothInvitePage,
});

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-on-background font-body-md px-4 py-8">
      <div className="mx-auto w-full max-w-xl flex flex-col gap-8">
        <header className="flex items-center justify-between">
          <SiteBrand />
          <ThemeMenu />
        </header>
        <main className="bg-surface border border-border-subtle rounded-xl p-6 md:p-8 flex flex-col gap-5">
          {children}
        </main>
      </div>
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <h1 className="font-headline-md text-headline-md text-on-surface break-words">{children}</h1>
  );
}

function BoothInvitePage() {
  const { token } = Route.useParams();
  const { data: invite } = useSuspenseQuery(inviteQuery(token));
  const { session, loading } = useAuth();
  const [linked, setLinked] = useState<{ shopName: string; isLive: boolean } | null>(null);

  if (invite.state !== "open") {
    return (
      <Shell>
        <Title>This invite can't be used</Title>
        <p className="text-on-surface-variant text-body-md">{INVITE_PROBLEMS[invite.state]}</p>
      </Shell>
    );
  }
  if (linked) return <Linked hostName={invite.hostName} {...linked} />;
  return (
    <Shell>
      <Title>{invite.hostName} invited you to be listed on their page</Title>
      <p className="text-on-surface-variant text-body-md">
        For people who rent a chair there and run their own business. Your shop's name, photo and a
        link to your booking page will show on their page. {invite.hostName} won't see your clients,
        appointments or money, and you won't see theirs.
      </p>
      {loading ? null : session ? (
        <ChooseShop token={token} onLinked={setLinked} />
      ) : (
        <SignInChoices next={`/booth-invite/${token}`} />
      )}
    </Shell>
  );
}

function SignInChoices({ next }: { next: string }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Link to="/auth" search={{ next, mode: "sign_up" }} className={primaryCls}>
        Create an account
      </Link>
      <Link to="/auth" search={{ next }} className={secondaryCls}>
        Sign in
      </Link>
    </div>
  );
}

function ChooseShop({
  token,
  onLinked,
}: {
  token: string;
  onLinked: (linked: { shopName: string; isLive: boolean }) => void;
}) {
  const { data: shops, error } = useQuery({
    queryKey: ["owner", "shops"],
    queryFn: () => getMyShops(),
  });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const shop = shops?.find(({ id }) => id === chosenId) ?? shops?.[0];
  const accept = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) =>
      acceptBoothInvite({ data: { token, shopId: id } }),
    onSuccess: ({ isLive }, { name }) => onLinked({ shopName: name, isLive }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (error) return <p className="text-error text-body-md">{error.message}</p>;
  if (!shops) return <p className="text-on-surface-variant text-body-md">Finding your shop…</p>;
  if (!shop) {
    return (
      <>
        <p className="text-on-surface-variant text-body-md">
          First set up your own shop, with your services and prices. You'll come back here to
          accept.
        </p>
        <Link
          to="/onboarding/owner"
          search={{ invite: token }}
          className={`${primaryCls} self-start`}
        >
          Set up your shop
        </Link>
      </>
    );
  }
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        accept.mutate(shop);
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="font-label-md text-label-md text-on-surface mb-2">
          Which shop is yours?
        </legend>
        {shops.map(({ id, name }) => (
          <label key={id} className="flex items-center gap-3 text-body-md text-on-surface">
            <input
              type="radio"
              name="shop"
              checked={id === shop.id}
              onChange={() => setChosenId(id)}
              className="accent-primary"
            />
            {name}
          </label>
        ))}
      </fieldset>
      <button type="submit" disabled={accept.isPending} className={`${primaryCls} self-start`}>
        {accept.isPending ? "Accepting…" : "Accept"}
      </button>
    </form>
  );
}

function Linked({
  hostName,
  shopName,
  isLive,
}: {
  hostName: string;
  shopName: string;
  isLive: boolean;
}) {
  return (
    <Shell>
      <Title>
        {shopName} is linked to {hostName}
      </Title>
      <p className="text-on-surface-variant text-body-md">
        {isLive
          ? "Clients can now find you on their page. You can end the link at any time, in your Team tab."
          : "You'll show on their page once your own shop is open. Start a trial or choose a plan to open it."}
      </p>
      {isLive ? (
        <Link to="/owner" className={`${primaryCls} self-start`}>
          Go to your shop
        </Link>
      ) : (
        <Link to="/owner/subscribe" className={`${primaryCls} self-start`}>
          Choose a plan
        </Link>
      )}
    </Shell>
  );
}
