import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Spec R16: zod 4.6.6 or later everywhere (GHSA-mrhx-c7xc-m3w5), with no adapter package.

const MIN_ZOD = [4, 6, 6];

const packageJson = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const lockfile = readFileSync(new URL("../../bun.lock", import.meta.url), "utf8");

function isAtLeast(version: string, minimum: number[]): boolean {
  const parts = version.split(".").map(Number);
  for (let i = 0; i < minimum.length; i++) {
    if (parts[i] !== minimum[i]) return parts[i] > minimum[i];
  }
  return true;
}

describe("dependencies", () => {
  it("asks for zod 4.6.6 or later", () => {
    const range = packageJson.dependencies?.zod ?? "";
    const version = /^\^(\d+\.\d+\.\d+)$/.exec(range)?.[1];
    assert.ok(version, `expected a caret range for zod, got "${range}"`);
    assert.ok(isAtLeast(version, MIN_ZOD), `zod range ${range} allows versions below 4.6.6`);
  });

  it("lockfile has no zod below 4.6.6", () => {
    const versions = [...lockfile.matchAll(/"zod@(\d+\.\d+\.\d+)"/g)].map((m) => m[1]);
    assert.ok(versions.length > 0, "expected zod in bun.lock");
    const tooOld = versions.filter((version) => !isAtLeast(version, MIN_ZOD));
    assert.deepEqual(tooOld, []);
  });

  it("zod-adapter is gone", () => {
    const declared = { ...packageJson.dependencies, ...packageJson.devDependencies };
    assert.equal("@tanstack/zod-adapter" in declared, false, "still in package.json");
    assert.equal(lockfile.includes("@tanstack/zod-adapter"), false, "still in bun.lock");
  });
});
