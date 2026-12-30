type Box = { left: number; top: number; width: number; height: number };

const NOTICE_MS = 1_500;
const MS_PER_WORD = 270;

/** How long a note stays when the tour plays by itself. */
export const readingMs = (text: string): number =>
  NOTICE_MS + text.trim().split(/\s+/).length * MS_PER_WORD;

/** A figure on its way up: `share` of it, written the same way. */
export function countingText(text: string, share: number): string {
  if (share >= 1) return text;
  return text.replace(/\d[\d,]*(?:\.\d+)?/, (figure) => {
    const digits = figure.split(".")[1]?.length ?? 0;
    return (Number(figure.replaceAll(",", "")) * share).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: figure.includes(","),
    });
  });
}

/** Between a note and what it points at. The pointer is in it. */
const GAP = 12;
/** Keeps the pointer off the note's round corners. */
const POINTER_INSET = 20;

const between = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(value, Math.max(low, high)));

/** Where a note goes, measured from the page's own corner, so it scrolls along with the page. */
export function notePlace(input: {
  page: Omit<Box, "height">;
  note: Pick<Box, "width" | "height">;
  target: Box;
  below: boolean;
}): { left: number; top: number; pointer: number } {
  const { page, note, target, below } = input;
  const middle = target.left - page.left + target.width / 2;
  const left = between(middle - note.width / 2, 0, page.width - note.width);
  const top = below ? target.top + target.height + GAP : target.top - GAP - note.height;
  return {
    left,
    top: top - page.top,
    pointer: between(middle - left, POINTER_INSET, note.width - POINTER_INSET),
  };
}

type Span = { top: number; bottom: number };

/** Where to scroll so the block is in the free space between the bar on top and the controls. */
export function scrollTopFor(input: { scrollY: number; block: Span; free: Span }): number {
  const { scrollY, block, free } = input;
  const room = free.bottom - free.top - (block.bottom - block.top);
  return Math.max(0, scrollY + block.top - free.top - Math.max(0, room / 2));
}
