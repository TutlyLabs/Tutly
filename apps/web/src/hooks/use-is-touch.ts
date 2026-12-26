import { useSyncExternalStore } from "react";

const TOUCH = "(pointer: coarse)";

const watch = (onChange: () => void) => {
  const query = window.matchMedia(TOUCH);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** A phone or a tablet, however it is held. */
export const useIsTouch = () =>
  useSyncExternalStore(
    watch,
    () => window.matchMedia(TOUCH).matches,
    () => false,
  );
