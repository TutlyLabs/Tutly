import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { DayKey } from "@tutly/utils/engagement";

import { swallowNextClick } from "./use-row-touch";

/** Where it would land: before the entry at `index`, the lifted one left out. */
export interface Spot {
  day: DayKey | null;
  index: number;
}

export interface Lifted {
  id: string;
  spot: Spot | null;
}

const START_PX = 4;
const EDGE_PX = 72;
/** Only small things are tilted while they hang on the pointer. */
const CARD_PX = 320;
const LATER = "later";

/** Marks a list to drop into, and its entries. */
export const dropList = (day: DayKey | null) => ({ "data-drop": day ?? LATER });
export const dropEntry = (id: string) => ({ "data-entry": id });

const isBefore = (box: DOMRect, x: number, y: number, isGrid: boolean) =>
  isGrid
    ? y < box.top || (y < box.bottom && x < box.left + box.width / 2)
    : y < box.top + box.height / 2;

function spotAt(x: number, y: number, id: string): Spot | null {
  const list = document
    .elementsFromPoint(x, y)
    .map((element) => element.closest<HTMLElement>("[data-drop]"))
    .find((element) => element !== null);
  if (!list) return null;
  const entries = [
    ...list.querySelectorAll<HTMLElement>("[data-entry]"),
  ].filter((entry) => entry.dataset.entry !== id);
  const isGrid = list.hasAttribute("data-grid");
  const next = entries.findIndex((entry) =>
    isBefore(entry.getBoundingClientRect(), x, y, isGrid),
  );
  const { drop } = list.dataset;
  return {
    day: drop === LATER ? null : (drop ?? null),
    index: next === -1 ? entries.length : next,
  };
}

/** The part of the page that scrolls. */
const scrollerOf = (element: Element) =>
  element.closest("main") ?? document.documentElement;

/**
 * Lifts an entry and lets it follow the pointer. The copy moves without a
 * render, so it stays under the finger on a slow phone too.
 */
export function useDrag(onDrop: (id: string, spot: Spot) => void) {
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const cancel = useRef<() => void>(undefined);
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  });
  useEffect(() => () => cancel.current?.(), []);

  const lift = useCallback(
    (from: PointerEvent, entry: HTMLElement, isHeld = false) => {
      const id = entry.dataset.entry;
      if (!id) return;
      cancel.current?.();
      const box = entry.getBoundingClientRect();
      const { clientX: startX, clientY: startY, pointerId } = from;
      const scroller = scrollerOf(entry);
      let copy: HTMLElement | null = null;
      let spot: Spot | null = null;
      let point = { x: startX, y: startY };
      let frame = 0;

      const begin = () => {
        copy = entry.cloneNode(true) as HTMLElement;
        copy.removeAttribute("data-entry");
        copy.setAttribute("aria-hidden", "true");
        copy.dataset.flying = "";
        Object.assign(copy.style, {
          position: "fixed",
          zIndex: "60",
          left: `${box.left}px`,
          top: `${box.top}px`,
          width: `${box.width}px`,
          margin: "0",
          pointerEvents: "none",
        });
        document.body.append(copy);
        document.documentElement.style.cursor = "grabbing";
        setLifted({ id, spot: null });
        frame = requestAnimationFrame(follow);
      };
      const follow = () => {
        const { x, y } = point;
        const tilt = box.width < CARD_PX ? " rotate(2deg)" : "";
        copy!.style.transform = `translate(${x - startX}px, ${y - startY}px)${tilt}`;
        const view = scroller.getBoundingClientRect();
        const above = Math.max(0, view.top + EDGE_PX - y);
        const below = Math.max(0, y - (view.bottom - EDGE_PX));
        scroller.scrollTop += (below - above) / 5;
        const next = spotAt(x, y, id);
        if (next?.day !== spot?.day || next?.index !== spot?.index) {
          spot = next;
          setLifted({ id, spot });
        }
        frame = requestAnimationFrame(follow);
      };

      const move = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        point = { x: event.clientX, y: event.clientY };
        const way = Math.hypot(point.x - startX, point.y - startY);
        if (!copy && way >= START_PX) begin();
      };
      const up = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        const target = copy && event.type === "pointerup" ? spot : null;
        if (copy) swallowNextClick();
        end();
        if (target) drop.current(id, target);
      };
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || !copy) return;
        event.stopPropagation();
        end();
      };
      function end() {
        cancelAnimationFrame(frame);
        copy?.remove();
        document.documentElement.style.cursor = "";
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        window.removeEventListener("keydown", onKey, true);
        cancel.current = undefined;
        setLifted(null);
      }
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      window.addEventListener("keydown", onKey, true);
      cancel.current = end;
      if (isHeld) begin();
    },
    [],
  );

  /** For a handle or a whole card, with a mouse or a pen. */
  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      const entry = event.currentTarget.closest<HTMLElement>("[data-entry]");
      if (!entry) return;
      // Otherwise the browser selects text or drags a link.
      event.preventDefault();
      lift(event.nativeEvent, entry);
    },
    [lift],
  );

  return { lifted, lift, onPointerDown };
}

export type Drag = ReturnType<typeof useDrag>;
