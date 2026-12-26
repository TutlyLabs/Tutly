"use client";

import * as React from "react";

/*
 * Five small happy moments, and no others. Transform and opacity only, no
 * layer over the page, gone in under a second.
 */

const SPARK =
  "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z";
const SVG = "http://www.w3.org/2000/svg";
const OUT = "cubic-bezier(.2,.8,.3,1)";

const isCalm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function move(
  element: Element,
  frames: Keyframe[],
  duration: number,
  delay = 0,
  easing = OUT,
) {
  return element.animate(frames, { duration, delay, easing, fill: "both" });
}

/** Moves only for its time: at rest the page looks as it does without it. */
function moveOnce(...args: Parameters<typeof move>) {
  const animation = move(...args);
  animation.finished.then(
    () => animation.cancel(),
    () => undefined,
  );
}

interface Sparkles {
  count?: number;
  /** A CSS colour, or several in turn. */
  colors?: string[];
  reach?: number;
  delay?: number;
}

function sparkle(
  element: HTMLElement,
  {
    count = 8,
    colors = ["var(--foreground)"],
    reach = 20,
    delay = 0,
  }: Sparkles,
) {
  if (getComputedStyle(element).position === "static") {
    element.style.position = "relative";
  }
  const box = document.createElement("span");
  box.setAttribute("aria-hidden", "true");
  box.style.cssText =
    "position:absolute;left:50%;top:50%;pointer-events:none;z-index:1";
  const [halfWidth, halfHeight] = [
    element.offsetWidth / 2,
    element.offsetHeight / 2,
  ];
  let last: Animation | undefined;
  for (let i = 0; i < count; i++) {
    const size = i % 2 ? 10 : 15;
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.style.cssText = `position:absolute;display:block;width:${size}px;height:${size}px;margin:${-size / 2}px;color:${colors[i % colors.length]}`;
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", SPARK);
    path.setAttribute("fill", "currentColor");
    svg.append(path);
    box.append(svg);

    const angle = ((i + 0.3) / count) * Math.PI * 2;
    const at = (share: number, distance: number) =>
      `translate(${Math.cos(angle) * (halfWidth * share + distance)}px,${Math.sin(angle) * (halfHeight * share + distance)}px)`;
    const far = reach * (i % 2 ? 0.7 : 1);
    last = move(
      svg,
      [
        { transform: `${at(0.8, 0)} scale(0)`, opacity: 1 },
        {
          transform: `${at(1, far * 0.7)} scale(1) rotate(20deg)`,
          opacity: 1,
          offset: 0.45,
        },
        { transform: `${at(1, far)} scale(0) rotate(50deg)`, opacity: 0 },
      ],
      520,
      delay + (i % 3) * 25,
    );
  }
  element.append(box);
  const remove = () => box.remove();
  last?.finished.then(remove, remove);
}

function drawTick(element: Element, delay: number) {
  for (const path of element.querySelectorAll("svg path")) {
    path.setAttribute("pathLength", "1");
    moveOnce(
      path,
      [
        { strokeDasharray: "1 1", strokeDashoffset: 1 },
        { strokeDasharray: "1 1", strokeDashoffset: 0 },
      ],
      200,
      delay,
      "ease-out",
    );
  }
}

const MOMENTS = {
  /** All tests pass. The circle with the tick. */
  passed(circle: HTMLElement) {
    moveOnce(
      circle,
      [
        { transform: "scale(.5)" },
        { transform: "scale(1.12)", offset: 0.6 },
        { transform: "none" },
      ],
      260,
    );
    drawTick(circle, 120);
    sparkle(circle, { colors: ["var(--success)"], delay: 160 });
  },
  /** Handed in. The button, once it says so. */
  handedIn(button: HTMLElement) {
    moveOnce(button, [{ transform: "scale(.96)" }, { transform: "none" }], 200);
    drawTick(button, 90);
    sparkle(button, { count: 12, reach: 16, delay: 140 });
  },
  /** A day counts. Its circle; a child with `data-fill` grows with ink. */
  day(circle: HTMLElement) {
    const fill = circle.querySelector("[data-fill]");
    if (fill) {
      moveOnce(fill, [{ transform: "scale(0)" }, { transform: "none" }], 240);
    }
    drawTick(circle, 160);
    sparkle(circle, { count: 7, reach: 15, delay: 200 });
  },
  /** A week is finished. The element around its seven days. */
  week(days: HTMLElement) {
    [...days.children].forEach((day, i) => {
      moveOnce(
        day,
        [
          { transform: "none" },
          { transform: "translateY(-5px)" },
          { transform: "none" },
        ],
        260,
        i * 30,
        "ease-in-out",
      );
      if (i % 2 === 0 && day instanceof HTMLElement) {
        sparkle(day, { count: 5, reach: 13, delay: 100 + i * 30 });
      }
    });
  },
  /** A badge. The element around its picture. */
  badge(holder: HTMLElement, colors?: string[]) {
    const [picture] = holder.children;
    if (picture) {
      moveOnce(
        picture,
        [
          { transform: "scale(.8)", opacity: 0 },
          { transform: "scale(1.05)", opacity: 1, offset: 0.6 },
          { transform: "none", opacity: 1 },
        ],
        380,
      );
    }
    sparkle(holder, { count: 12, reach: 26, colors, delay: 220 });
  },
};

export type Moment = keyof typeof MOMENTS;

/** When several come together, only the greatest moves. */
const GREATEST_FIRST: Moment[] = ["badge", "week", "day", "handedIn", "passed"];
/** Long enough for all answers to one action to arrive. */
const TOGETHER_MS = 80;
const PLAYING_MS = 900;

interface Waiting {
  moment: Moment;
  element: HTMLElement;
  colors?: string[];
}
let waiting: Waiting[] = [];
let busyUntil = 0;

function play() {
  const [first] = waiting.sort(
    (a, b) =>
      GREATEST_FIRST.indexOf(a.moment) - GREATEST_FIRST.indexOf(b.moment),
  );
  waiting = [];
  if (!first?.element.isConnected) return;
  busyUntil = Date.now() + PLAYING_MS;
  MOMENTS[first.moment](first.element, first.colors);
}

/**
 * Call it after the new state is on the page, and only as the answer to
 * something the person did just now. Never for staff work, a message, or
 * opening a page. Prefer `useCelebration`.
 */
export function celebrate(
  moment: Moment,
  element: HTMLElement | null,
  colors?: string[],
) {
  if (!element || isCalm() || Date.now() < busyUntil) return;
  waiting.push({ moment, element, colors });
  if (waiting.length === 1) setTimeout(play, TOGETHER_MS);
}

/**
 * Celebrates when `happened` turns true while the page is open. What was true
 * when the page opened only stands there.
 */
export function useCelebration<T extends HTMLElement>(
  moment: Moment,
  /** Undefined while it is not known yet. */
  happened: boolean | undefined,
  colors?: string[],
) {
  const ref = React.useRef<T>(null);
  const before = React.useRef(happened);
  React.useEffect(() => {
    if (happened && before.current === false) {
      celebrate(moment, ref.current, colors);
    }
    if (happened !== undefined) before.current = happened;
  }, [moment, happened, colors]);
  return ref;
}
