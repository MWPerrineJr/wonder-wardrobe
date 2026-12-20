import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applyRequestIdHeader, readRequestId, requestWithId } from "./request-id.ts";

describe("readRequestId", () => {
  it("prefers x-request-id, then cf-ray", () => {
    const fromHeader = readRequestId(
      new Request("https://example.test/", { headers: { "x-request-id": "req-1" } }),
    );
    assert.equal(fromHeader, "req-1");
    const fromRay = readRequestId(
      new Request("https://example.test/", { headers: { "cf-ray": "ray-9" } }),
    );
    assert.equal(fromRay, "ray-9");
  });
});

describe("requestWithId", () => {
  it("copies the id onto the request", () => {
    const tagged = requestWithId(new Request("https://example.test/"), "abc");
    assert.equal(tagged.headers.get("x-request-id"), "abc");
  });

  it("does not require cloning the incoming Request object", () => {
    const request = new Request("https://example.test/", { method: "GET" });
    const tagged = requestWithId(request, "abc");
    assert.equal(tagged.url, request.url);
    assert.equal(tagged.headers.get("x-request-id"), "abc");
  });

  it("keeps the method, headers and body when the host makes headers read-only", async () => {
    const request = new Request("https://example.test/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"name":"Test Shop"}',
    });
    // Cloudflare Workers, where the site is hosted, throws on this call.
    request.headers.set = () => {
      throw new TypeError("Can't modify immutable headers.");
    };

    const tagged = requestWithId(request, "abc");

    assert.equal(tagged.method, "POST");
    assert.equal(tagged.headers.get("x-request-id"), "abc");
    assert.equal(tagged.headers.get("content-type"), "application/json");
    assert.deepEqual(await tagged.json(), { name: "Test Shop" });
  });
});

describe("applyRequestIdHeader", () => {
  it("sets the response header when missing", () => {
    const response = applyRequestIdHeader(new Response("ok"), "abc");
    assert.equal(response.headers.get("x-request-id"), "abc");
  });
});
