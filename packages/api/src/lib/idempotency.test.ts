import { describe, expect, it } from "vitest";

import { idempotentId } from "./idempotency";

describe("idempotentId", () => {
  const key = "0123456789abcdef";

  it("is stable and shaped like a UUID", () => {
    const id = idempotentId("user-1", "message:g1", key);
    expect(id).toBe(idempotentId("user-1", "message:g1", key));
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("differs by user, operation and key", () => {
    const ids = [
      idempotentId("user-1", "message:g1", key),
      idempotentId("user-2", "message:g1", key),
      idempotentId("user-1", "message:g2", key),
      idempotentId("user-1", "message:g1", `${key}0`),
      idempotentId("user-1:message", "g1", key),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});
