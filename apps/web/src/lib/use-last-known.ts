import { useEffect, useState } from "react";

function read(key: string) {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

/**
 * The answer of the last visit until the new one is there (`undefined`), so
 * that a menu does not change under a finger.
 */
export function useLastKnown(key: string, now: boolean | undefined) {
  const [before] = useState(() => read(key));
  useEffect(() => {
    if (now === undefined) return;
    try {
      localStorage.setItem(key, String(now));
    } catch {
      // A full or closed storage only costs the memory.
    }
  }, [key, now]);
  return now ?? before;
}
