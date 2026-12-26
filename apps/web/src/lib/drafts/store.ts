import type { DraftStore, LocalCopy } from "./keeper";
import { isSame } from "./keeper";

const PREFIX = "tutly:draft:";

function parse(value: string | null): LocalCopy | null {
  try {
    const copy = JSON.parse(value ?? "null") as Partial<LocalCopy> | null;
    return copy?.files && typeof copy.changedAt === "number"
      ? { basedOn: null, ...copy, files: copy.files, changedAt: copy.changedAt }
      : null;
  } catch {
    return null;
  }
}

/**
 * Unsaved work of one person in one place. Every tab writes under its own name,
 * so two tabs without a connection cannot overwrite each other. A copy is
 * deleted as soon as the server has it, which also leaves nothing behind on a
 * shared computer.
 */
export function createDraftStore(
  storage: Storage,
  { userId, place, tabId }: { userId: string; place: string; tabId: string },
): DraftStore {
  const prefix = `${PREFIX}${userId}:${place}:`;
  const own = prefix + tabId;
  let adopted: string | null = null;

  return {
    read() {
      const found = Array.from({ length: storage.length }, (_, index) =>
        storage.key(index),
      )
        .filter((key): key is string => !!key?.startsWith(prefix))
        .map((key) => ({ key, copy: parse(storage.getItem(key)) }))
        .flatMap(({ key, copy }) => (copy ? [{ key, copy }] : []))
        .sort((a, b) => b.copy.changedAt - a.copy.changedAt);
      const [newest] = found;
      adopted = newest?.key ?? null;
      return newest?.copy ?? null;
    },
    write(copy) {
      try {
        storage.setItem(own, JSON.stringify(copy));
        // This tab goes on with it, so the earlier copy is out of date.
        if (adopted && adopted !== own) storage.removeItem(adopted);
        adopted = own;
        return true;
      } catch {
        return false;
      }
    },
    clear(saved) {
      const newer = saved && parse(storage.getItem(own));
      if (newer && !isSame(newer.files, saved)) return;
      storage.removeItem(own);
      if (adopted) storage.removeItem(adopted);
      adopted = null;
    },
  };
}
