import { CHART_COLORS, EmptyState, Panel } from "@/components/analytics/shared";
import { ratingsSentence } from "@/lib/analytics-sentences";
import type { SurveyStats } from "@/lib/analytics-types";

/** The most this many stars is a poor rating. */
const POOR_RATING = 2;

export function RatingsPanel({ surveys }: { surveys: SurveyStats }) {
  const { ratingCounts, invitesSent, responses } = surveys;
  const most = Math.max(...ratingCounts.map(({ count }) => count), 0);
  const bestFirst = [...ratingCounts].sort((a, b) => b.rating - a.rating);
  return (
    <Panel id="ratings" title="Ratings" says={ratingsSentence(ratingCounts)}>
      {most === 0 ? (
        <EmptyState message="No ratings in this period yet." />
      ) : (
        <ul className="flex flex-col gap-3">
          {bestFirst.map(({ rating, count }) => (
            <li
              key={rating}
              className="grid grid-cols-[2rem_1fr_2.5rem] items-center gap-3 text-label-sm"
            >
              <span className="text-on-surface-variant">{rating}★</span>
              <span aria-hidden="true" className="h-4 rounded-sm bg-surface-container">
                <span
                  data-bar
                  className="block h-4 rounded-sm"
                  style={{
                    width: `${(count / most) * 100}%`,
                    backgroundColor:
                      rating <= POOR_RATING ? "var(--color-negative)" : CHART_COLORS[0],
                  }}
                />
              </span>
              <span className="text-right font-semibold text-on-surface">{count}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-label-sm text-on-surface-variant">
        {invitesSent === 0
          ? "No survey invites were sent."
          : `${responses} of ${invitesSent} survey invites were answered.`}
      </p>
    </Panel>
  );
}
