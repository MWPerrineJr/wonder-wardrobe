import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

/** The colors set in one block of styles.css, by token name. */
function colorsIn(blockStart: string): Record<string, string> {
  const start = css.indexOf(blockStart);
  if (start === -1) return {};
  const block = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map((match) => [match[1], match[2]]),
  );
}

const dark = colorsIn("@theme {");
const light = colorsIn(':root[data-theme="light"] {');

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

function contrast(first: string, second: string): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (high! + 0.05) / (low! + 0.05);
}

// WCAG AA: 4.5 for text, 3 for the shapes and lines of a chart.
const TEXT = 4.5;
const GRAPHIC = 3;
const PAGE = ["background", "surface", "surface-container"];
const PAIRS: [color: string, on: string[], minimum: number][] = [
  ["on-background", PAGE, TEXT],
  ["on-surface", [...PAGE, "surface-variant", "surface-container-high"], TEXT],
  ["on-surface-variant", [...PAGE, "surface-variant"], TEXT],
  ["text-muted", PAGE, TEXT],
  ["muted-foreground", [...PAGE, "muted", "popover"], TEXT],
  ["primary", PAGE, TEXT],
  ["error", PAGE, TEXT],
  ["destructive", PAGE, TEXT],
  ["positive", PAGE, TEXT],
  ["negative", PAGE, TEXT],
  ["on-primary", ["primary"], TEXT],
  ["primary-foreground", ["primary"], TEXT],
  ["on-primary-container", ["primary-container"], TEXT],
  ["on-primary-fixed", ["primary-fixed-dim"], TEXT],
  ["on-secondary", ["secondary"], TEXT],
  ["secondary-foreground", ["secondary"], TEXT],
  ["on-error", ["error"], TEXT],
  ["destructive-foreground", ["destructive"], TEXT],
  ["accent-foreground", ["accent"], TEXT],
  ["popover-foreground", ["popover"], TEXT],
  ["on-photo", ["photo-fade"], TEXT],
  ["caution", PAGE, GRAPHIC],
  ...[1, 2, 3, 4, 5, 6].map((n): [string, string[], number] => [`chart-${n}`, PAGE, GRAPHIC]),
];

test("the light theme sets every color the dark theme does", () => {
  assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort());
});

test("text and charts are readable in the light theme", () => {
  const tooFaint = PAIRS.flatMap(([color, backgrounds, minimum]) =>
    backgrounds
      .map((on) => ({
        color,
        on,
        ratio: contrast(light[color] ?? "#ffffff", light[on] ?? "#ffffff"),
      }))
      .filter(({ ratio }) => ratio < minimum)
      .map(({ on, ratio }) => `${color} on ${on}: ${ratio.toFixed(2)}, needs ${minimum}`),
  );
  assert.deepEqual(tooFaint, []);
});

test("error messages and example text use the theme's colors", () => {
  const src = new URL("../", import.meta.url);
  const fixedColors = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".tsx"))
    .flatMap((path) =>
      [
        ...readFileSync(new URL(path, src), "utf8").matchAll(
          /\btext-red-[56]00\b|placeholder:text-[\w-]+\/\d+/g,
        ),
      ].map(([color]) => `${path}: ${color}`),
    );
  assert.deepEqual(fixedColors, []);
});

/** One color over another at the given opacity. */
function tint(top: string, share: number, under: string): string {
  const channels = [1, 3, 5].map((at) => {
    const [above, below] = [top, under].map((hex) => parseInt(hex.slice(at, at + 2), 16));
    return Math.round(above! * share + below! * (1 - share))
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

test("rust text is readable in both themes, also on a rust tint", () => {
  const rustText = [...css.matchAll(/--text-color-primary: (#[0-9a-f]{6});/g)].map(
    ([, hex]) => hex,
  );
  assert.equal(rustText.length, 2, "each theme sets --text-color-primary");

  const tooFaint = [dark, light].flatMap((colors, theme) => {
    const page = [...PAGE, "surface-container-high"].map((name) => colors[name]!);
    const tinted = [0.1, 0.15].map((share) => tint(colors["primary"]!, share, colors["surface"]!));
    return [...page, ...tinted]
      .map((on) => ({ on, ratio: contrast(rustText[theme]!, on) }))
      .filter(({ ratio }) => ratio < TEXT)
      .map(({ on, ratio }) => `${rustText[theme]} on ${on}: ${ratio.toFixed(2)}, needs ${TEXT}`);
  });
  assert.deepEqual(tooFaint, []);
});
