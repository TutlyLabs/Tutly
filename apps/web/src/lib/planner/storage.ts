import SuperJSON from "superjson";

import type { Unsent } from "./outbox";
import type { CourseWork, Kind, SyncAnswer } from "./types";

/*
 * localStorage, because it is written before the next line runs. A tab that is
 * closed right after a todo was added loses nothing, other tabs hear of it, and
 * the first picture of the page already has its rows.
 */

const PREFIX = "tutly:plan:";

/** What the server knows, up to `cursor`. */
export type Known = Omit<SyncAnswer, "isAll" | "now"> & { offset?: number };

const deviceStorage = () => localStorage;

/** Never throws: storage can be full, or switched off. */
function areaOf(storage: () => Storage) {
  const attempt = <T>(work: () => T, otherwise: T): T => {
    try {
      return work();
    } catch {
      return otherwise;
    }
  };
  return {
    read: <T>(key: string): T | null =>
      attempt(() => {
        const text = storage().getItem(key);
        return text ? SuperJSON.parse<T>(text) : null;
      }, null),
    write: (key: string, value: unknown): boolean =>
      attempt(() => {
        storage().setItem(key, SuperJSON.stringify(value));
        return true;
      }, false),
    remove: (key: string) =>
      attempt(() => storage().removeItem(key), undefined),
    keysWith: (prefix: string): string[] =>
      attempt(
        () => Object.keys(storage()).filter((key) => key.startsWith(prefix)),
        [],
      ),
  };
}

export type PlannerStorage = ReturnType<typeof storageOf>;

/** What this device keeps for one account. */
export function storageOf(userId: string, storage = deviceStorage) {
  const { read, write, remove, keysWith } = areaOf(storage);
  const own = `${PREFIX}${userId}:`;
  const unsentPrefix = `${own}unsent:`;
  const known = `${own}known`;
  const work = `${own}work`;
  return {
    readKnown: () => read<Known>(known),
    writeKnown: (value: Known) => write(known, value),

    readUnsent<K extends Kind>(kind: K): Map<string, Unsent<K>> {
      const prefix = `${unsentPrefix}${kind}:`;
      return new Map(
        keysWith(prefix).flatMap((key): [string, Unsent<K>][] => {
          const value = read<Unsent<K>>(key);
          return value ? [[key.slice(prefix.length), value]] : [];
        }),
      );
    },
    readUnsentOf: <K extends Kind>(kind: K, id: string) =>
      read<Unsent<K>>(`${unsentPrefix}${kind}:${id}`) ?? undefined,
    writeUnsent(kind: Kind, id: string, value: Unsent | undefined) {
      const key = `${unsentPrefix}${kind}:${id}`;
      if (!value) return remove(key);
      if (write(key, value)) return;
      // Full: the lists can be fetched again, this cannot.
      remove(known);
      remove(work);
      write(key, value);
    },

    readWork: () => read<CourseWork>(work) ?? undefined,
    writeWork: (value: CourseWork) => write(work, value),

    /** What another tab wrote, or null when it is not about this account. */
    readEvent(key: string | null): "known" | "unsent" | null {
      if (key === known) return "known";
      return key?.startsWith(unsentPrefix) ? "unsent" : null;
    },
  };
}

/**
 * Leaves nothing to read for the next person at a shared computer. What could
 * not be sent yet stays, and only its owner's account shows it again.
 */
export function forgetPlans({ except }: { except?: string } = {}) {
  const { keysWith, remove } = areaOf(deviceStorage);
  for (const key of keysWith(PREFIX)) {
    const isKept =
      except !== undefined && key.startsWith(`${PREFIX}${except}:`);
    if (!isKept && !key.includes(":unsent:")) remove(key);
  }
}
