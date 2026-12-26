import type { LoadedDraft } from "./place";

const FRESH_MS = 10_000;

interface Ahead {
  answer: Promise<LoadedDraft>;
  /** Afterwards it may have changed on another device. */
  until: number;
}

const loaded = new Map<string, Ahead>();

/** Asks for a draft while the pointer is still on its way to the link. */
export function loadAhead(name: string, load: () => Promise<LoadedDraft>) {
  const known = loaded.get(name);
  if (known && known.until > Date.now()) return;
  const answer = load();
  answer.catch(() => loaded.delete(name));
  loaded.set(name, { answer, until: Date.now() + FRESH_MS });
}

/** A new draft is empty, so nobody has to be asked. */
export function startsEmpty(name: string) {
  const answer = Promise.resolve({ isOn: true, draft: null });
  loaded.set(name, { answer, until: Infinity });
}

/** Only once: after that the draft has been worked on. */
export function takeAhead(name: string): Promise<LoadedDraft> | null {
  const known = loaded.get(name);
  loaded.delete(name);
  return known && known.until > Date.now() ? known.answer : null;
}
