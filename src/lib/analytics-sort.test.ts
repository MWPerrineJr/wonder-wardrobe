import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { nextSort, sortRows } from "./analytics-sort.ts";

const rows = [
  { name: "Beard trim", sales: 700, rating: null },
  { name: "Color", sales: 2000, rating: 4.5 },
  { name: "cut", sales: 700, rating: 4.9 },
];
const names = (sorted: typeof rows) => sorted.map((row) => row.name);

describe("sortRows", () => {
  it("sorts numbers both ways, and keeps the order of equal ones", () => {
    assert.deepEqual(names(sortRows(rows, (r) => r.sales, "descending")), [
      "Color",
      "Beard trim",
      "cut",
    ]);
    assert.deepEqual(names(sortRows(rows, (r) => r.sales, "ascending")), [
      "Beard trim",
      "cut",
      "Color",
    ]);
  });

  it("sorts names by letter, whatever their case", () => {
    assert.deepEqual(names(sortRows(rows, (r) => r.name, "descending")), [
      "cut",
      "Color",
      "Beard trim",
    ]);
  });

  it("puts rows without a value last, both ways", () => {
    for (const direction of ["ascending", "descending"] as const) {
      assert.equal(names(sortRows(rows, (r) => r.rating, direction)).at(-1), "Beard trim");
    }
  });

  it("leaves the rows it was given alone", () => {
    sortRows(rows, (r) => r.sales, "descending");
    assert.equal(rows[0]!.name, "Beard trim");
  });
});

describe("nextSort", () => {
  it("starts a figure with the highest, and a name with A", () => {
    const bySales = { column: "sales", direction: "descending" } as const;
    assert.deepEqual(nextSort(bySales, "hours"), { column: "hours", direction: "descending" });
    assert.deepEqual(nextSort(bySales, "name"), { column: "name", direction: "ascending" });
  });

  it("turns around the column it's already sorted by", () => {
    const start = { column: "sales", direction: "descending" } as const;
    const turned = nextSort(start, "sales");
    assert.deepEqual(turned, { column: "sales", direction: "ascending" });
    assert.deepEqual(nextSort(turned, "sales"), start);
  });
});
