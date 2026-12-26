import { useEffect } from "react";

import { isIOS, isNative } from "@/lib/native";

interface Area {
  top: number;
  height: number;
}

/**
 * Tells which part of the window the keyboard leaves free. Browsers lay it over
 * the page, and only the visual viewport knows. Returns how to stop.
 */
function watchVisibleArea(onChange: (area: Area) => void) {
  const view = window.visualViewport;
  let keyboard = 0;
  const tell = () =>
    onChange({
      top: view?.offsetTop ?? 0,
      height: Math.min(
        view?.height ?? window.innerHeight,
        window.innerHeight - keyboard,
      ),
    });
  tell();
  view?.addEventListener("resize", tell);
  view?.addEventListener("scroll", tell);

  let isGone = false;
  const listeners: { remove: () => Promise<void> }[] = [];
  // The app on an iPhone is not told by the viewport.
  if (isNative() && isIOS()) {
    void import("@capacitor/keyboard").then(async ({ Keyboard }) => {
      const added = await Promise.all([
        Keyboard.addListener("keyboardWillShow", ({ keyboardHeight }) => {
          keyboard = keyboardHeight;
          tell();
        }),
        Keyboard.addListener("keyboardWillHide", () => {
          keyboard = 0;
          tell();
        }),
      ]);
      if (isGone) added.forEach((listener) => void listener.remove());
      else listeners.push(...added);
    });
  }

  return () => {
    isGone = true;
    view?.removeEventListener("resize", tell);
    view?.removeEventListener("scroll", tell);
    listeners.forEach((listener) => void listener.remove());
  };
}

/** Keeps an element that covers the screen above the keyboard. */
export function useVisibleArea(
  ref: React.RefObject<HTMLElement | null>,
  isOn: boolean,
) {
  useEffect(() => {
    const element = ref.current;
    if (!isOn || !element) return;
    const stop = watchVisibleArea(({ top, height }) => {
      element.style.height = `${height}px`;
      element.style.top = `${top}px`;
    });
    return () => {
      stop();
      element.style.height = "";
      element.style.top = "";
    };
  }, [ref, isOn]);
}

/** Puts an element that is fixed to the bottom directly on the keyboard. */
export function useAboveKeyboard(
  ref: React.RefObject<HTMLElement | null>,
  isOn: boolean,
) {
  useEffect(() => {
    const element = ref.current;
    if (!isOn || !element) return;
    const stop = watchVisibleArea(({ top, height }) => {
      const covered = Math.max(0, window.innerHeight - top - height);
      element.style.bottom = `${covered}px`;
    });
    return () => {
      stop();
      element.style.bottom = "";
    };
  }, [ref, isOn]);
}
