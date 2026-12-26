import type React from "react";
import { useEffect, useRef } from "react";

import { haptics } from "@/lib/haptics";

const HOLD_MS = 320;
/** Up to here a finger that rests is not a swipe. */
const STILL_PX = 8;
const ACT_PX = 72;
const MAX_PX = 112;

/**
 * A row under a finger: to the right, to the left, or held to lift it. The row
 * follows the finger without a render. Scrolling stays with the browser.
 */
export function useRowTouch({
  onRight,
  onLeft,
  onHold,
}: {
  onRight?: () => void;
  onLeft?: () => void;
  onHold?: (event: PointerEvent) => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const stop = useRef<() => void>(undefined);
  const isHeld = useRef(false);
  useEffect(() => () => stop.current?.(), []);
  // A held row moves with the finger and the page stays. The browser asks for
  // such a listener when the finger comes down, so it is always there.
  useEffect(() => {
    const element = row.current;
    const hold = (event: TouchEvent) => {
      if (isHeld.current) event.preventDefault();
    };
    element?.addEventListener("touchmove", hold, { passive: false });
    return () => element?.removeEventListener("touchmove", hold);
  }, []);

  function onPointerDown(down: React.PointerEvent) {
    const element = row.current;
    if (down.pointerType !== "touch" || !element) return;
    stop.current?.();
    const { clientX: startX, clientY: startY, nativeEvent, pointerId } = down;
    let distance = 0;
    let isSwipe = false;
    let isReady = false;

    const show = (x: number) => {
      element.style.transform = x ? `translateX(${x}px)` : "";
      element.parentElement?.style.setProperty(
        "--swipe",
        String(Math.min(1, Math.abs(x) / ACT_PX)),
      );
      element.parentElement?.toggleAttribute("data-right", x > 0);
      element.parentElement?.toggleAttribute("data-left", x < 0);
    };
    const timer = setTimeout(() => {
      if (!onHold) return;
      end();
      isHeld.current = true;
      const release = () => (isHeld.current = false);
      window.addEventListener("touchend", release, { once: true });
      window.addEventListener("touchcancel", release, { once: true });
      void haptics.medium();
      onHold(nativeEvent);
    }, HOLD_MS);

    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const x = event.clientX - startX;
      const y = event.clientY - startY;
      if (!isSwipe) {
        if (Math.hypot(x, y) < STILL_PX) return;
        clearTimeout(timer);
        const isSideways = Math.abs(x) > Math.abs(y) * 1.4;
        if (!isSideways || !(x > 0 ? onRight : onLeft)) return end();
        isSwipe = true;
        element.style.transition = "none";
      }
      const allowed = (x > 0 ? onRight : onLeft) ? x : 0;
      // Beyond the point where it acts it gets harder to pull.
      const over = Math.max(0, Math.abs(allowed) - ACT_PX);
      distance =
        Math.sign(allowed) *
        Math.min(MAX_PX, Math.min(Math.abs(allowed), ACT_PX) + over / 3);
      show(distance);
      const isNowReady = Math.abs(allowed) >= ACT_PX;
      if (isNowReady !== isReady) void haptics.selection();
      isReady = isNowReady;
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const act = isReady ? (distance > 0 ? onRight : onLeft) : undefined;
      if (isSwipe) swallowNextClick();
      end();
      if (event.type === "pointerup") act?.();
    };
    function end() {
      clearTimeout(timer);
      element!.style.transition = "";
      show(0);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      stop.current = undefined;
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    stop.current = end;
  }

  return { ref: row, onPointerDown };
}

/** Letting go after a swipe or a drag is not a click on what lies there. */
export function swallowNextClick() {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallow, true), 60);
}
