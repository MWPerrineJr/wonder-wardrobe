import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { DEMO_PARTS, TOUR_STEPS } from "@/components/demo/demo-parts";
import { CONTROLS_ID, TourNote } from "@/components/demo/tour-note";
import { useHighlight } from "@/components/demo/use-highlight";
import {
  prefersStill,
  useIsPageVisible,
  useTouchedPage,
  type useGuidedTour,
} from "@/hooks/use-guided-tour";
import { readingMs } from "@/lib/tour-notes";

const QUIET_BUTTON =
  "rounded-lg border border-border-subtle px-4 py-2 text-label-md text-on-surface hover:border-primary";
const MAIN_BUTTON =
  "rounded-lg bg-primary px-4 py-2 text-label-md font-bold text-on-primary hover:bg-primary/90";

/** With some dates chosen, a part isn't on the page. Then the tour goes on without it. */
const MISSING_MS = 5_000;

/** Plays like a short film on the real page: notes float beside what they explain, one by one. */
export function GuidedTour({
  tour,
}: {
  tour: ReturnType<typeof useGuidedTour> & { step: number };
}) {
  const { step, isPlaying, goTo, setIsPlaying, end } = tour;
  const current = TOUR_STEPS[step]!;
  const isLast = step === TOUR_STEPS.length - 1;
  const [shownStep, setShownStep] = useState<number | null>(null);
  const isVisible = useIsPageVisible();

  useHighlight(current.at);
  useTouchedPage(
    CONTROLS_ID,
    useCallback(() => setIsPlaying(false), [setIsPlaying]),
  );

  const isRunning = isPlaying && !isLast && isVisible;
  const stayMs = shownStep === step ? readingMs(current.text) : MISSING_MS;
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setTimeout(() => goTo(step + 1), stayMs);
    return () => window.clearTimeout(timer);
  }, [isRunning, step, stayMs, goTo]);

  // While it plays, everything but the part it's about is dimmed.
  useEffect(() => {
    if (!isPlaying) return;
    document.body.dataset["tourPlaying"] = "";
    return () => {
      delete document.body.dataset["tourPlaying"];
    };
  }, [isPlaying]);

  return (
    <>
      <div aria-live="polite">
        <TourNote
          key={step}
          step={current}
          isPlaying={isPlaying}
          onShown={useCallback(() => setShownStep(step), [step])}
        />
      </div>
      <Controls
        label={current.part.title}
        partIndex={current.partIndex}
        onEnd={end}
        focusOn={isLast}
      >
        {!isLast && !prefersStill() && (
          <button type="button" className={QUIET_BUTTON} onClick={() => setIsPlaying(!isPlaying)}>
            {isPlaying ? "Pause" : "Play"}
          </button>
        )}
        {step > 0 && (
          <button type="button" className={QUIET_BUTTON} onClick={() => goTo(step - 1)}>
            Back
          </button>
        )}
        {isLast ? (
          <>
            <button type="button" className={QUIET_BUTTON} onClick={end}>
              Look around
            </button>
            <Link to="/onboarding/owner" className={MAIN_BUTTON}>
              Start your free trial
            </Link>
          </>
        ) : (
          <>
            <button type="button" className={MAIN_BUTTON} onClick={() => goTo(step + 1)}>
              Next
            </button>
            <button type="button" className={QUIET_BUTTON} onClick={end}>
              Skip
            </button>
          </>
        )}
      </Controls>
    </>
  );
}

/** At the bottom, so the part it's about stays in view and can be used. */
function Controls(props: {
  label: string;
  partIndex: number;
  /** Next is gone at the last note, so the keyboard needs a place to go on from. */
  focusOn: boolean;
  onEnd: () => void;
  children: React.ReactNode;
}) {
  const { label, partIndex, focusOn, onEnd, children } = props;
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => card.current?.focus({ preventScroll: true }), [focusOn]);
  return (
    <div
      ref={card}
      id={CONTROLS_ID}
      role="dialog"
      aria-label="Tour"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") onEnd();
      }}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-2xl flex-col gap-3 rounded-xl border border-primary bg-surface p-4 shadow-lg outline-none sm:flex-row sm:items-center short:max-w-none short:p-3"
    >
      <div className="min-w-0">
        <p className="text-label-sm text-on-surface-variant">
          {partIndex + 1} of {DEMO_PARTS.length}
        </p>
        <h2 className="text-body-md font-semibold text-on-surface">{label}</h2>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:shrink-0 sm:flex-nowrap">
        {children}
      </div>
    </div>
  );
}
