// crypto.randomUUID needs a secure context; getRandomValues does not.
export const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

export function createIdempotencyKeys() {
  let current: { payload: string; key: string } | null = null;

  return {
    /** The same key until the payload changes or `done` is called. */
    keyFor(payload: unknown): string {
      const serialized = JSON.stringify(payload);
      if (current?.payload !== serialized) {
        current = { payload: serialized, key: randomKey() };
      }
      return current.key;
    },
    /** Call after success, so the same content can be sent again on purpose. */
    done() {
      current = null;
    },
  };
}
