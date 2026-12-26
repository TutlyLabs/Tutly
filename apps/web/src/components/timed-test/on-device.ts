import type { Keeper, Unsent } from "./session";

const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

const DEVICE = "tutly:device";

/** Private windows and full disks refuse to store. Then it works without. */
function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

let unstored: string | undefined;

let tab: string | null = null;

/**
 * This browser and this open page, the same however often it is asked for. Every
 * load is a new page, so of two windows with one test only the last one goes on.
 */
export function thisSeat() {
  const known = attempt(() => localStorage.getItem(DEVICE));
  const device = known ?? (unstored ??= random());
  if (!known) attempt(() => localStorage.setItem(DEVICE, device));
  return { device, tab: (tab ??= random()) };
}

/** Coming back after the test was left is opening it again. */
export const giveUpSeat = () => {
  tab = null;
};

const keyOf = (testId: string, userId: string) =>
  `tutly:test:${userId}:${testId}`;

/** What is not on the server yet. Of one person, because labs are shared. */
export function deviceKeeper(testId: string, userId: string): Keeper {
  const key = keyOf(testId, userId);
  return {
    read() {
      const stored = attempt(() => localStorage.getItem(key));
      const unsent = attempt(() => JSON.parse(stored ?? "null") as unknown);
      const { sittingId, answers } = (unsent ?? {}) as Partial<Unsent>;
      return sittingId && answers ? (unsent as Unsent) : null;
    },
    write(unsent) {
      attempt(() =>
        unsent
          ? localStorage.setItem(key, JSON.stringify(unsent))
          : localStorage.removeItem(key),
      );
    },
  };
}
