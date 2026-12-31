import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { SurveyForm } from "@/components/survey-form";
import {
  getSurveyInvite,
  submitSurveyFeedback,
  type SurveyInviteView,
} from "@/lib/survey.functions";

// Survey tokens are uuids. A malformed token is just a bad link, so treat it as
// an invalid invite instead of letting server-side validation throw a 500.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const inviteQuery = (token: string) =>
  queryOptions({
    queryKey: ["survey", "invite", token],
    queryFn: async (): Promise<SurveyInviteView> =>
      UUID_RE.test(token) ? getSurveyInvite({ data: { token } }) : { status: "invalid" },
  });

export const Route = createFileRoute("/survey/$token")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>) => {
    const raw = Number(search["r"]);
    const r = Number.isInteger(raw) && raw >= 1 && raw <= 5 ? raw : undefined;
    return r ? { r } : {};
  },
  head: () => ({
    meta: [
      { title: "How was your visit? — The Standing Chair" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ params, context }) => context.queryClient.ensureQueryData(inviteQuery(params.token)),

  errorComponent: () => (
    <Shell>
      <h1 className="font-headline-md text-headline-md text-on-surface">
        We couldn&apos;t open this survey
      </h1>
      <p className="text-on-surface-variant text-body-md">
        The link may have expired. If you still want to share how your visit went, reply to the
        email we sent you and we&apos;ll pass it along.
      </p>
      <Link to="/" className="self-start text-primary font-bold text-label-md">
        Browse shops
      </Link>
    </Shell>
  ),
  notFoundComponent: () => (
    <Shell>
      <p className="text-on-surface-variant text-body-md">This survey link isn&apos;t valid.</p>
      <Link to="/" className="self-start text-primary font-bold text-label-md">
        Browse shops
      </Link>
    </Shell>
  ),

  component: SurveyPage,
});

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="glass-panel rounded-xl p-6 sm:p-8 w-full max-w-lg flex flex-col gap-4">
        {children}
      </div>
    </div>
  );
}

function SurveyPage() {
  const { token } = Route.useParams();
  const { r } = Route.useSearch();
  const { data: invite } = useSuspenseQuery(inviteQuery(token));

  if (invite.status !== "ok") {
    const copy =
      invite.status === "used"
        ? "This survey has already been submitted — thank you!"
        : invite.status === "expired"
          ? "This survey link has expired."
          : "This survey link isn't valid.";
    return (
      <Shell>
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Thanks for stopping by
        </h1>
        <p className="text-on-surface-variant text-body-md">{copy}</p>
        <Link to="/" className="self-start text-primary font-bold text-label-md">
          Browse shops
        </Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <SurveyForm
        invite={invite}
        firstRating={r}
        title="h1"
        send={(answer) => submitSurveyFeedback({ data: { token, ...answer } })}
      />
    </Shell>
  );
}
