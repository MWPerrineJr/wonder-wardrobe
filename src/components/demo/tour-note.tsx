import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { TourStep } from "@/components/demo/demo-parts";
import { prefersStill, whenOnPage } from "@/hooks/use-guided-tour";
import { notePlace, scrollTopFor } from "@/lib/tour-notes";

export const CONTROLS_ID = "tour-controls";
const BAR_ID = "demo-bar";
/** Between the note and the bar above or the controls below. */
const MARGIN = 16;

type Place = ReturnType<typeof notePlace>;

/** A note that floats beside the part of the page it explains. It scrolls along with the page. */
export function TourNote(props: { step: TourStep; isPlaying: boolean; onShown: () => void }) {
  const { step, isPlaying, onShown } = props;
  const { at, text, below = false } = step;
  const note = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const hasPlace = place !== null;

  useLayoutEffect(() => {
    const page = note.current!.offsetParent as HTMLElement;
    const put = () => {
      const target = document.querySelector(at);
      setPlace(target && placeBeside(note.current!, page, target, below));
    };
    const stopLooking = whenOnPage(at, () => {
      put();
      onShown();
    });
    // Tables and charts that load or change size move the rest of the page.
    const sizes = new ResizeObserver(put);
    sizes.observe(page);
    return () => {
      stopLooking();
      sizes.disconnect();
    };
  }, [at, below, onShown]);

  // On to the next note, or back to this one after the visitor looked around.
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    const target = document.querySelector(at);
    if (!hasPlace || !target || (!isPlaying && scrolledFor.current === at)) return;
    scrolledFor.current = at;
    scrollToBoth(note.current!, target);
  }, [at, hasPlace, isPlaying]);

  return (
    <div
      ref={note}
      data-testid="tour-note"
      className={`pointer-events-none absolute z-[35] w-max max-w-[min(20rem,100%)] ${hasPlace ? "" : "invisible"}`}
      style={{ left: place?.left ?? 0, top: place?.top ?? 0 }}
    >
      <div
        className={`relative rounded-xl border border-primary bg-surface px-4 py-3 text-body-md text-on-surface shadow-lg ${hasPlace ? "motion-safe:animate-in motion-safe:fade-in motion-safe:fill-mode-both motion-safe:delay-300 motion-safe:duration-500" : ""} ${below ? "motion-safe:slide-in-from-top-3" : "motion-safe:slide-in-from-bottom-3"}`}
      >
        {text}
        <span
          aria-hidden="true"
          className={`absolute size-3 -translate-x-1/2 rotate-45 border-primary bg-surface ${below ? "-top-[7px] border-l border-t" : "-bottom-[7px] border-b border-r"}`}
          style={{ left: place?.pointer ?? 0 }}
        />
      </div>
    </div>
  );
}

function placeBeside(note: HTMLElement, page: HTMLElement, target: Element, below: boolean) {
  return notePlace({
    page: page.getBoundingClientRect(),
    note: { width: note.offsetWidth, height: note.offsetHeight },
    target: target.getBoundingClientRect(),
    below,
  });
}

function scrollToBoth(note: HTMLElement, target: Element) {
  const boxes = [note.getBoundingClientRect(), target.getBoundingClientRect()];
  const bar = document.getElementById(BAR_ID)?.offsetHeight ?? 0;
  const controls = document.getElementById(CONTROLS_ID)?.getBoundingClientRect().top;
  window.scrollTo({
    top: scrollTopFor({
      scrollY: window.scrollY,
      block: {
        top: Math.min(...boxes.map(({ top }) => top)),
        bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
      },
      free: { top: bar + MARGIN, bottom: (controls ?? window.innerHeight) - MARGIN },
    }),
    behavior: prefersStill() ? "auto" : "smooth",
  });
}
