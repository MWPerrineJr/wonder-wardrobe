import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseMoney, parsePercent, percentText } from "./money-input.ts";

describe("parseMoney", () => {
  it("reads what people type as whole cents", () => {
    for (const [typed, cents] of [
      ["12", 1200],
      ["12.5", 1250],
      ["$1,234.56", 123456],
      [" 0.07 ", 7],
      [".50", 50],
      ["19.99", 1999],
    ] as const) {
      assert.equal(parseMoney(typed), cents, typed);
    }
  });

  it("counts an empty box as nothing", () => {
    assert.equal(parseMoney(""), 0);
  });

  it("refuses anything that isn't an amount", () => {
    for (const typed of ["abc", "-5", "1.234", "1e3", ".", "12 34"]) {
      assert.equal(parseMoney(typed), null, typed);
    }
  });
});

describe("parsePercent", () => {
  it("reads a rate in thousandths of a percent", () => {
    assert.equal(parsePercent("8.25"), 8_250);
    assert.equal(parsePercent("8.875%"), 8_875);
    assert.equal(parsePercent("4"), 4_000);
    assert.equal(parsePercent(""), 0);
  });

  it("refuses anything else", () => {
    for (const typed of ["8.8755", "-1", "ten", "."])
      assert.equal(parsePercent(typed), null, typed);
  });

  it("is shown the way it was typed", () => {
    assert.equal(percentText(8_250), "8.25");
    assert.equal(percentText(4_000), "4");
  });
});
