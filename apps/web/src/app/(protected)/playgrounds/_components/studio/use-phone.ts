"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Phones, also when they are held sideways. */
const PHONE = "(max-width: 767px), (pointer: coarse) and (max-width: 1023px)";

const watch = (onChange: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Known from the first moment, so that the other editor never loads. */
export const useIsPhone = () =>
  useSyncExternalStore(
    watch,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );

/** Smaller than this, and it is only the address bar. */
const KEYBOARD_PX = 120;

export interface Visible {
  top: number;
  height: number | null;
  hasKeyboard: boolean;
}

/** The part of the page above the keyboard, which phones lay over it. */
export function useVisible(): Visible {
  const [visible, setVisible] = useState<Visible>({
    top: 0,
    height: null,
    hasKeyboard: false,
  });
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => {
      // Somebody has zoomed in, so the two say different things.
      if (view.scale > 1.05) return;
      setVisible({
        top: view.offsetTop,
        height: view.height,
        hasKeyboard: window.innerHeight - view.height > KEYBOARD_PX,
      });
    };
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
    };
  }, []);
  return visible;
}
