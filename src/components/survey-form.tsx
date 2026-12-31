import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { SampleButton } from "@/components/demo/sample-button";
import type { SurveyInviteView } from "@/lib/survey.functions";

const inputClass =
  "w-full bg-surface-container border border-border-subtle rounded p-3 text-on-surface focus:border-primary focus:outline-none font-body-md text-body-md";

const GOOGLE_BUTTON =
  "self-start bg-primary text-on-primary px-6 py-3 rounded font-bold text-label-md";

/** What a client fills in after a visit, and the thanks for it. In the demo nothing is sent (R35). */
export function SurveyForm({
  invite,
  firstRating,
  title: Title,
  isSample = false,
  send,
}: {
  invite: SurveyInviteView;
  firstRating?: number;
  title: "h1" | "h2";
  isSample?: boolean;
  send: (answer: {
    rating: number;
    message: string;
  }) => Promise<{ promptGoogle: boolean; googleReviewUrl: string | null }>;
}) {
  const [rating, setRating] = useState(firstRating ?? invite.ratingHint ?? 0);

  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [googleUrl, setGoogleUrl] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => send({ rating, message: message.trim() }),
    onSuccess: (result) => {
      setSent(true);
      if (result.promptGoogle) setGoogleUrl(result.googleReviewUrl);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not save your feedback"),
  });

  if (sent) {
    return (
      <>
        <Title className="font-headline-md text-headline-md text-on-surface">Thank you!</Title>
        <p className="text-on-surface-variant text-body-md">
          {isSample && "This is a demo, so nothing was sent. A real client reads: "}
          Your feedback is on its way to {invite.shopName}. They read every response, and someone
          will follow up if anything needs fixing.
        </p>
        {/* Same invitation for every rating: asking only happy customers ("review
            gating") breaks Google's review policy. */}
        {(isSample || googleUrl) && (
          <>
            <p className="text-on-surface-variant text-body-md">
              Would you also like to share your experience publicly? Google reviews help other
              customers find {invite.shopName}.
            </p>
            {isSample ? (
              <SampleButton opens="your Google reviews" className={GOOGLE_BUTTON}>
                Review on Google
              </SampleButton>
            ) : (
              <a
                href={googleUrl ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={GOOGLE_BUTTON}
              >
                Review on Google
              </a>
            )}
          </>
        )}
      </>
    );
  }

  const valid = message.trim().length >= 5 && rating >= 1 && rating <= 5;

  return (
    <>
      <Title className="font-headline-md text-headline-md text-on-surface">
        {invite.customerName ? `${invite.customerName}, how` : "How"} was your visit to{" "}
        {invite.shopName}?
      </Title>
      {invite.providerName && (
        <p className="text-on-surface-variant text-body-md">You saw {invite.providerName}.</p>
      )}
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) mutation.mutate();
        }}
      >
        <div>
          <label className="font-label-md text-label-md text-on-surface-variant block mb-1">
            Rating *
          </label>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRating(r)}
                aria-label={`${r} star${r > 1 ? "s" : ""}`}
                className={`w-10 h-10 rounded border transition-colors ${
                  r <= rating
                    ? "border-primary text-primary font-bold"
                    : "border-border-subtle text-on-surface-variant"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="font-label-md text-label-md text-on-surface-variant block mb-1">
            Tell us about it *
          </label>
          <textarea
            required
            rows={4}
            minLength={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What stood out? What could be better?"
            className={inputClass}
          />
        </div>
        <button
          type="submit"
          disabled={!valid || mutation.isPending}
          className="self-start bg-primary text-on-primary px-6 py-3 rounded font-bold text-label-md disabled:opacity-50"
        >
          {mutation.isPending ? "Sending…" : "Send feedback"}
        </button>
      </form>
    </>
  );
}
