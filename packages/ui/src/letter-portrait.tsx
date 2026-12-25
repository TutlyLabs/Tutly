import * as React from "react";

import { cn } from "@tutly/utils";

const ink = (share: number) =>
  `color-mix(in srgb, currentColor ${share}%, transparent)`;

/** Ground and letter. The pairs keep the same colours in both themes. */
export const PORTRAIT_COLOURS = {
  terracotta: ["#b94f2b", "#ffe9dc"],
  navy: ["#1f3b66", "#dfe9f8"],
  forest: ["#1f5c41", "#ddf1e3"],
  marigold: ["#efb02f", "#33230a"],
  plum: ["#5e2f55", "#f6e3f2"],
  stone: ["#ddd6ca", "#3b3328"],
  sky: ["#bbd2e8", "#17324f"],
  ink: ["#26282f", "#f3f1ec"],
} as const;

/** Sizes are in em, where 1em is the height of the portrait. */
export const PORTRAIT_PATTERNS = {
  lines: `repeating-linear-gradient(${ink(26)} 0 0.025em, transparent 0.025em 0.14em)`,
  grid: `repeating-linear-gradient(${ink(24)} 0 0.025em, transparent 0.025em 0.2em), repeating-linear-gradient(90deg, ${ink(24)} 0 0.025em, transparent 0.025em 0.2em)`,
  slant: `repeating-linear-gradient(135deg, ${ink(26)} 0 0.03em, transparent 0.03em 0.17em)`,
  rings: `repeating-radial-gradient(circle at 100% 0, ${ink(28)} 0 0.025em, transparent 0.025em 0.2em)`,
  dots: `radial-gradient(${ink(32)} 0.028em, transparent 0.034em) 0 0 / 0.17em 0.17em`,
} as const;

export type PortraitColour = keyof typeof PORTRAIT_COLOURS;
export type PortraitPattern = keyof typeof PORTRAIT_PATTERNS;

const colours = Object.keys(PORTRAIT_COLOURS) as PortraitColour[];
const patterns = Object.keys(PORTRAIT_PATTERNS) as PortraitPattern[];

export function hashOf(text: string) {
  let hash = 7;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return hash;
}

/** The portrait a person starts with, always the same for the same name. */
export function defaultPortrait(name: string) {
  const hash = hashOf(name.trim().toLowerCase());
  return {
    letter: (Array.from(name.trim())[0] ?? "?").toUpperCase(),
    colour: colours[hash % colours.length]!,
    pattern: patterns[(hash >>> 4) % patterns.length]!,
  };
}

export function LetterPortrait({
  name,
  letter,
  colour,
  pattern,
  size,
  className,
}: {
  name: string;
  letter?: string;
  colour?: PortraitColour;
  pattern?: PortraitPattern;
  /** Leave out to fill the parent, which then sets the height. */
  size?: number;
  className?: string;
}) {
  const start = defaultPortrait(name);
  const [ground, text] = PORTRAIT_COLOURS[colour ?? start.colour];
  return (
    <span
      aria-hidden
      data-slot="portrait"
      className={cn(
        "relative block shrink-0 overflow-hidden select-none",
        size === undefined && "[container-type:size] size-full",
        className,
      )}
      style={{
        width: size,
        height: size,
        borderRadius: size && Math.round(size * 0.3),
        background: ground,
        color: text,
      }}
    >
      <span
        className="font-letter absolute inset-0 grid place-items-center leading-none font-extrabold"
        style={{
          fontSize: size ?? "100cqh",
          background: PORTRAIT_PATTERNS[pattern ?? start.pattern],
        }}
      >
        <span className="translate-y-[0.05em] text-[0.8em] leading-none">
          {letter ?? start.letter}
        </span>
      </span>
    </span>
  );
}
