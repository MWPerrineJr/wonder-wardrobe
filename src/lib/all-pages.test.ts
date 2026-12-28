import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { allPages, PAGE_SIZE } from "./all-pages.ts";

/** Hands over at most a page at a time, as the database's API does. */
function listOf(length: number) {
  const rows = Array.from({ length }, (_, i) => i);
  const asked: [number, number][] = [];
  const load = async (from: number, to: number) => {
    asked.push([from, to]);
    return { data: rows.slice(from, Math.min(to + 1, from + PAGE_SIZE)), error: null };
  };
  return { rows, asked, load };
}

describe("allPages", () => {
  it("loads a list longer than one page, in order and without repeats", async () => {
    const { rows, load } = listOf(2 * PAGE_SIZE + 1);
    assert.deepEqual(await allPages("test", load), rows);
  });

  it("asks once for a short list", async () => {
    const { asked, load } = listOf(3);
    assert.equal((await allPages("test", load)).length, 3);
    assert.deepEqual(asked, [[0, PAGE_SIZE - 1]]);
  });

  it("stops after a last page that is exactly full", async () => {
    const { rows, load } = listOf(PAGE_SIZE);
    assert.deepEqual(await allPages("test", load), rows);
  });

  it("fails instead of returning part of a list", async () => {
    const load = async (from: number) =>
      from === 0
        ? { data: Array.from({ length: PAGE_SIZE }, () => 1), error: null }
        : { data: null, error: { message: "gone" } };
    await assert.rejects(allPages("test", load), /Something went wrong/);
  });
});
