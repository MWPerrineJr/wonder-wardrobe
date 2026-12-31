import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { countingText, notePlace, readingMs, scrollTopFor } from "./tour-notes.ts";

describe("countingText", () => {
  it("keeps the way the figure is written", () => {
    assert.equal(countingText("$35,683", 0.5), "$17,842");
    assert.equal(countingText("$35683.08", 0.5), "$17841.54");
    assert.equal(countingText("4.62", 0.5), "2.31");
    assert.equal(countingText("91%", 0), "0%");
    assert.equal(countingText("-$1,200", 0.5), "-$600");
  });

  it("ends on exactly the figure it started from", () => {
    for (const text of ["$35,683.08", "$35683.08", "4.60", "412", "—"]) {
      assert.equal(countingText(text, 1), text);
    }
  });

  it("leaves text without a figure alone", () => {
    assert.equal(countingText("—", 0.5), "—");
  });
});

describe("readingMs", () => {
  it("gives a longer note more time, and a short one enough to notice", () => {
    assert.ok(readingMs("Two words") >= 2_000);
    assert.ok(readingMs("one two three four five six") > readingMs("one two three"));
  });
});

describe("notePlace", () => {
  const page = { left: 20, top: 100, width: 335 };
  const note = { width: 280, height: 80 };

  it("floats above what it explains, with its pointer in the middle of it", () => {
    const target = { left: 20, top: 500, width: 335, height: 256 };
    assert.deepEqual(notePlace({ page, note, target, below: false }), {
      left: 27.5,
      top: 308,
      pointer: 140,
    });
  });

  it("can float below it", () => {
    const target = { left: 20, top: 500, width: 335, height: 40 };
    assert.equal(notePlace({ page, note, target, below: true }).top, 452);
  });

  it("stays on the page beside an edge, and still points at the target", () => {
    const right = { left: 315, top: 500, width: 40, height: 40 };
    const place = notePlace({ page, note, target: right, below: false });
    assert.equal(place.left, 55);
    assert.equal(place.pointer, 260);
    const left = { left: 20, top: 500, width: 10, height: 40 };
    assert.deepEqual(notePlace({ page, note, target: left, below: false }).left, 0);
    assert.equal(notePlace({ page, note, target: left, below: false }).pointer, 20);
  });
});

describe("scrollTopFor", () => {
  const free = { top: 100, bottom: 700 };

  it("puts the note and what it explains in the middle of the free space", () => {
    assert.equal(scrollTopFor({ scrollY: 1000, block: { top: 900, bottom: 1300 }, free }), 1700);
  });

  it("starts at the top of them when they don't fit", () => {
    assert.equal(scrollTopFor({ scrollY: 1000, block: { top: 900, bottom: 1900 }, free }), 1800);
  });

  it("never asks for a place above the page", () => {
    assert.equal(scrollTopFor({ scrollY: 0, block: { top: 110, bottom: 200 }, free }), 0);
  });
});
