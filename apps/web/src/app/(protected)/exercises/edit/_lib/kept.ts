import type { Form } from "./form";

/** What was begun and not published, on this device only. */
const keyOf = (id: string) => `exercise:edit:${id}`;
/** Beyond this the browser may refuse everything else, too. */
const MAX_LENGTH = 1_500_000;

interface Kept {
  at: number;
  form: Form;
}

export function readKeptForm(id: string, storedAt?: Date): Form | null {
  try {
    const kept = JSON.parse(
      localStorage.getItem(keyOf(id)) ?? "null",
    ) as Kept | null;
    // Saved since, perhaps by somebody else: that counts.
    if (!kept?.form || (storedAt && kept.at < storedAt.getTime())) return null;
    return kept.form;
  } catch {
    return null;
  }
}

export function keepForm(id: string, form: Form) {
  try {
    const text = JSON.stringify({ at: Date.now(), form } satisfies Kept);
    if (text.length <= MAX_LENGTH) localStorage.setItem(keyOf(id), text);
  } catch {
    // Then it is only on the page.
  }
}

export function forgetForm(id: string) {
  try {
    localStorage.removeItem(keyOf(id));
  } catch {
    // Nothing was kept.
  }
}
