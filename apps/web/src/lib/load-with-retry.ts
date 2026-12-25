const PAUSE_MS = 1000;

/** Weak connections drop requests, so a failed download is tried again. */
export async function loadWithRetry<T>(
  load: () => Promise<T>,
  retries = 2,
  pause = PAUSE_MS,
): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (retries <= 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, pause));
    return loadWithRetry(load, retries - 1, pause * 2);
  }
}

/** A part of the app could not be downloaded, often because of a new release. */
export const isLoadError = (error: Error) =>
  error.name === "ChunkLoadError" ||
  /Loading (CSS )?chunk|dynamically imported module/i.test(error.message);
