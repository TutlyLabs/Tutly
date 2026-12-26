const KEY = "tutly:invite";
const VALID_MS = 24 * 60 * 60_000;

/** The list somebody wanted before signing in. The home opens it once. */
export function keepInvite(key: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ key, at: Date.now() }));
  } catch {
    // The link can be opened again after signing in.
  }
}

export function takeInvite(): string | null {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    localStorage.removeItem(KEY);
    const { key, at } = JSON.parse(text) as { key?: unknown; at?: unknown };
    const isValid = typeof at === "number" && Date.now() - at < VALID_MS;
    return isValid && typeof key === "string" ? key : null;
  } catch {
    return null;
  }
}
