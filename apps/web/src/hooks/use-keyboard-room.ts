import { useEffect, useState } from "react";

import { isIOS, isNative } from "@/lib/native";

/** Less than this is a bar of the browser that comes and goes. */
const KEYBOARD_PX = 150;

/**
 * The height that is left above the keyboard of a phone, or `null` while it is
 * closed. The focus of a field says nothing: Android closes the keyboard and
 * leaves the field its focus.
 */
export function useKeyboardRoom(): number | null {
  const [room, setRoom] = useState<number | null>(null);
  // The app on an iPhone is not told by the viewport.
  useEffect(() => {
    if (!isNative() || !isIOS()) return;
    let isGone = false;
    const listeners: { remove: () => Promise<void> }[] = [];
    void import("@capacitor/keyboard").then(async ({ Keyboard }) => {
      const added = await Promise.all([
        Keyboard.addListener("keyboardWillShow", ({ keyboardHeight }) =>
          setRoom(window.innerHeight - keyboardHeight),
        ),
        Keyboard.addListener("keyboardWillHide", () => setRoom(null)),
      ]);
      if (isGone) added.forEach((listener) => void listener.remove());
      else listeners.push(...added);
    });
    return () => {
      isGone = true;
      listeners.forEach((listener) => void listener.remove());
    };
  }, []);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view || (isNative() && isIOS())) return;
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    // Some browsers shrink the whole page, so the largest height is kept.
    let width = 0;
    let most = 0;
    const look = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        most = 0;
      }
      const height = view.height * view.scale;
      most = Math.max(most, window.innerHeight, height);
      setRoom(most - height > KEYBOARD_PX ? Math.round(view.height) : null);
    };
    look();
    view.addEventListener("resize", look);
    return () => view.removeEventListener("resize", look);
  }, []);
  return room;
}
