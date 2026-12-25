/**
 * Saves the newest value a moment after the last change, one save at a time.
 * A value that could not be saved is kept for the next try.
 */
export function createAutosave<T>(
  save: (value: T) => Promise<unknown>,
  delay = 1500,
) {
  let pending: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  };

  async function flush() {
    clearTimeout(timer);
    if (!pending || saving) return;
    const current = pending;
    pending = null;
    saving = true;
    try {
      await save(current.value);
      saving = false;
      if (pending) schedule();
    } catch {
      saving = false;
      pending ??= current;
    }
  }

  return {
    change(value: T) {
      pending = { value };
      schedule();
    },
    flush,
  };
}
