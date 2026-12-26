import { useEffect, useRef } from "react";

const HOLD_MS = 420;
/** A finger that moves further wants to scroll. */
const SLACK_PX = 10;

/** Holding something with a finger. A mouse has other ways to the same. */
export function useLongPress(onHold: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef({ x: 0, y: 0 });
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      // Links have a menu of their own.
      if ((event.target as Element).closest("a")) return;
      start.current = { x: event.clientX, y: event.clientY };
      stop();
      timer.current = setTimeout(onHold, HOLD_MS);
    },
    onPointerMove: ({ clientX, clientY }: React.PointerEvent) => {
      const { x, y } = start.current;
      if (Math.hypot(clientX - x, clientY - y) > SLACK_PX) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu: (event: React.MouseEvent) => {
      const isTouch = window.matchMedia("(pointer: coarse)").matches;
      const isLink = (event.target as Element).closest("a");
      if (isTouch && !isLink) event.preventDefault();
    },
  };
}
