import { useSyncExternalStore } from "react";

const PHONE = "(max-width: 767px)";

const watch = (onChange: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Null until it is known, so that nobody acts on the wrong answer. */
export const useIsPhone = (): boolean | null =>
  useSyncExternalStore(
    watch,
    () => window.matchMedia(PHONE).matches,
    () => null,
  );
