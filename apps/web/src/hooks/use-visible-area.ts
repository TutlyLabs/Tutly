import { useEffect } from "react";

import { isIOS, isNative } from "@/lib/native";

/**
 * Keeps an element that covers the screen above the keyboard. Browsers lay the
 * keyboard over the page, and only the visual viewport tells.
 */
export function useVisibleArea(
  ref: React.RefObject<HTMLElement | null>,
  isOn: boolean,
) {
  useEffect(() => {
    const element = ref.current;
    const view = window.visualViewport;
    if (!isOn || !element) return;

    let keyboard = 0;
    const fit = () => {
      const height = Math.min(
        view?.height ?? window.innerHeight,
        window.innerHeight - keyboard,
      );
      element.style.height = `${height}px`;
      element.style.top = `${view?.offsetTop ?? 0}px`;
    };
    fit();
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);

    let isGone = false;
    const listeners: { remove: () => Promise<void> }[] = [];
    // The app on an iPhone is not told by the viewport.
    if (isNative() && isIOS()) {
      void import("@capacitor/keyboard").then(async ({ Keyboard }) => {
        const added = await Promise.all([
          Keyboard.addListener("keyboardWillShow", ({ keyboardHeight }) => {
            keyboard = keyboardHeight;
            fit();
          }),
          Keyboard.addListener("keyboardWillHide", () => {
            keyboard = 0;
            fit();
          }),
        ]);
        if (isGone) added.forEach((listener) => void listener.remove());
        else listeners.push(...added);
      });
    }

    return () => {
      isGone = true;
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      listeners.forEach((listener) => void listener.remove());
      element.style.height = "";
      element.style.top = "";
    };
  }, [ref, isOn]);
}
