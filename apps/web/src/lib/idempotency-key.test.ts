import { describe, expect, it } from "vitest";

import { createIdempotencyKeys } from "./idempotency-key";

describe("createIdempotencyKeys", () => {
  it("keeps the key while the same content is being sent", () => {
    const keys = createIdempotencyKeys();
    expect(keys.keyFor({ text: "hi" })).toBe(keys.keyFor({ text: "hi" }));
  });

  it("changes the key when the content changes", () => {
    const keys = createIdempotencyKeys();
    expect(keys.keyFor({ text: "hi" })).not.toBe(keys.keyFor({ text: "ho" }));
  });

  it("lets the same content be sent again after success", () => {
    const keys = createIdempotencyKeys();
    const first = keys.keyFor({ text: "hi" });
    keys.done();
    expect(keys.keyFor({ text: "hi" })).not.toBe(first);
  });

  it("is long enough for the API", () => {
    expect(createIdempotencyKeys().keyFor("x")).toMatch(/^[0-9a-f]{32}$/);
  });
});
