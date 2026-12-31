import { countingText } from "@/lib/tour-notes";

/** The same as the bars, in styles.css. */
const DELAY_MS = 400;
const COUNT_MS = 900;

/**
 * Counts the figures in a part of the page up from zero. It works on the page itself, so the owner's
 * own screens don't need to know about the demo. It lets go of a figure as soon as the app changes it.
 */
export function countUp(part: HTMLElement): () => void {
  const figures = [...part.querySelectorAll("[data-figure]")].flatMap((element) => {
    const node = element.firstChild;
    return node instanceof Text ? [{ node, text: node.data, shown: node.data }] : [];
  });
  const show = (share: number) => {
    for (const figure of figures) {
      if (figure.node.data !== figure.shown) continue;
      figure.shown = countingText(figure.text, share);
      figure.node.data = figure.shown;
    }
  };
  const started = performance.now();
  const next = (now: number) => {
    const done = Math.min(1, Math.max(0, (now - started - DELAY_MS) / COUNT_MS));
    show(1 - (1 - done) ** 3);
    if (done < 1) frame = requestAnimationFrame(next);
  };
  let frame = requestAnimationFrame(next);
  return () => {
    cancelAnimationFrame(frame);
    show(1);
  };
}
