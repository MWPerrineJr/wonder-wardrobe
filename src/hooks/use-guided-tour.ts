import { useEffect, useState, useSyncExternalStore } from "react";

const SEEN_KEY = "tsc.demo-tour";
const LOOK_AGAIN_MS = 100;
/** The parts above a linked one can still be loading, which moves it down. */
const PAGE_GROWS_FOR_MS = 2_000;
const VISITOR_MOVES = ["wheel", "touchmove", "pointerdown", "keydown"];
const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"];

function wasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "yes");
  } catch {
    // Without storage, the tour just starts again next time.
  }
}

/** For someone who turned motion off on their device, nothing moves by itself. */
export const prefersStill = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The note the tour is at, or null, and whether it plays by itself. It starts once on each device. */
export function useGuidedTour(startsByItself: boolean) {
  const [step, setStep] = useState<number | null>(() => (startsByItself && !wasSeen() ? 0 : null));
  const [isPlaying, setIsPlaying] = useState(() => !prefersStill());
  return {
    step,
    isPlaying,
    goTo: setStep,
    setIsPlaying,
    start: () => {
      setStep(0);
      setIsPlaying(!prefersStill());
    },
    end: () => {
      rememberSeen();
      setStep(null);
    },
  };
}

/** Scrolling, tapping or typing on the page, but not on the tour's own controls. */
export function useTouchedPage(controlsId: string, onTouched: () => void) {
  useEffect(() => {
    const onPointer = (event: Event) => {
      const isControl = (event.target as Element).closest?.(`#${controlsId}`);
      if (event.type !== "pointerdown" || !isControl) onTouched();
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as Element;
      const scrollsPage = event.key === " " && target.id === controlsId;
      const isControl = target.closest?.(`#${controlsId}`);
      if (!isControl || scrollsPage || SCROLL_KEYS.includes(event.key)) onTouched();
    };
    const pointerEvents = ["wheel", "touchmove", "pointerdown"];
    for (const name of pointerEvents) window.addEventListener(name, onPointer, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      for (const name of pointerEvents) window.removeEventListener(name, onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [controlsId, onTouched]);
}

const watchVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

/** False while the page is in a tab nobody is looking at. */
export const useIsPageVisible = (): boolean =>
  useSyncExternalStore(watchVisibility, () => document.visibilityState === "visible");

/** The numbers may still be loading, so it looks until the part is there. */
export function whenOnPage(selector: string, found: (element: HTMLElement) => void): () => void {
  const look = () => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) return;
    window.clearInterval(timer);
    found(element);
  };
  const timer = window.setInterval(look, LOOK_AGAIN_MS);
  look();
  return () => window.clearInterval(timer);
}

export function scrollToPart(id: string): () => void {
  const stop = new AbortController();
  const stopLooking = whenOnPage(`#${id}`, (element) => scrollWhileGrowing(element, stop));
  return () => {
    stopLooking();
    stop.abort();
  };
}

/** Scrolls at once, and again each time the page grows, until the visitor moves it themselves. */
function scrollWhileGrowing(element: HTMLElement, stop: AbortController) {
  const page = new ResizeObserver(() => {
    element.scrollIntoView({ block: "start", behavior: prefersStill() ? "auto" : "smooth" });
  });
  page.observe(document.body);
  stop.signal.addEventListener("abort", () => page.disconnect());
  window.setTimeout(() => stop.abort(), PAGE_GROWS_FOR_MS);
  for (const move of VISITOR_MOVES) {
    window.addEventListener(move, () => stop.abort(), { passive: true, signal: stop.signal });
  }
}
