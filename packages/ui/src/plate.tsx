import * as React from "react";

import { cn } from "@tutly/utils";

import { hashOf } from "./letter-portrait";

export const PLATE_TONES = ["clay", "slate", "sage", "sand", "plum"] as const;
export type PlateTone = (typeof PLATE_TONES)[number];

export const plateSurface: Record<PlateTone, string> = {
  clay: "bg-(--clay) text-(--clay-ink) [--plate:var(--clay)]",
  slate: "bg-(--slate) text-(--slate-ink) [--plate:var(--slate)]",
  sage: "bg-(--sage) text-(--sage-ink) [--plate:var(--sage)]",
  sand: "bg-(--sand) text-(--sand-ink) [--plate:var(--sand)]",
  plum: "bg-(--plum) text-(--plum-ink) [--plate:var(--plum)]",
};

/** One course keeps one colour everywhere. */
export function toneOf(courseId: string): PlateTone {
  return PLATE_TONES[hashOf(courseId) % PLATE_TONES.length]!;
}

const drawings = {
  page: (
    <>
      <rect x="6" y="10" width="148" height="100" rx="12" />
      <path d="M6 32h148M18 21h.1M28 21h.1M38 21h.1" />
      <rect
        x="20"
        y="46"
        width="52"
        height="50"
        rx="6"
        fill="currentColor"
        fillOpacity=".16"
      />
      <path d="M86 52h52M86 66h40M86 80h52M86 94h24" />
    </>
  ),
  tree: (
    <>
      <path d="M80 26 40 64M80 26l40 38M40 64 18 102M40 64l20 38M120 64l-18 38" />
      <g fill="var(--plate)">
        <circle cx="80" cy="24" r="14" />
        <circle cx="40" cy="64" r="13" />
        <circle cx="18" cy="102" r="11" />
        <circle cx="60" cy="102" r="11" />
        <circle cx="102" cy="102" r="11" />
      </g>
      <circle cx="120" cy="64" r="13" fill="currentColor" />
    </>
  ),
  array: (
    <>
      <rect x="6" y="42" width="34" height="34" rx="7" />
      <rect x="44" y="42" width="34" height="34" rx="7" />
      <rect x="82" y="42" width="34" height="34" rx="7" fill="currentColor" />
      <rect x="120" y="42" width="34" height="34" rx="7" />
      <path d="M99 104V88m-7 6 7-7 7 7" />
    </>
  ),
  table: (
    <>
      <rect x="8" y="10" width="144" height="100" rx="10" />
      <path d="M8 36h144M8 61h144M8 86h144M58 10v100M106 10v100" />
      <path d="M58 36h48v25H58z" fill="currentColor" stroke="none" />
    </>
  ),
  code: (
    <>
      <path d="M10 22h70M26 42h96M26 62h54M42 82h84M26 102h40" />
      <path d="M96 62h22" strokeWidth="7" />
    </>
  ),
  network: (
    <>
      <path d="M30 60h36M94 48l30-20M94 72l30 20" />
      <rect x="66" y="42" width="30" height="36" rx="7" fill="currentColor" />
      <circle cx="20" cy="60" r="11" />
      <circle cx="136" cy="24" r="12" />
      <circle cx="136" cy="96" r="12" />
    </>
  ),
  plot: (
    <>
      <path d="M14 8v96h136" />
      <path d="M26 92c26-2 34-60 62-60s30 34 58 16" />
      <circle cx="88" cy="32" r="6" fill="currentColor" />
    </>
  ),
  book: (
    <>
      <path d="M80 26C62 14 38 12 12 16v82c26-4 50-2 68 10 18-12 42-14 68-10V16c-26-4-50-2-68 10ZM80 26v82" />
      <path d="M28 38c12-1 24 0 36 5M28 58c12-1 24 0 36 5" />
    </>
  ),
};

export type PlateDrawing = keyof typeof drawings;

const words: [PlateDrawing, RegExp][] = [
  [
    "table",
    /\b(sql|dbms|databases?|joins?|tables?|normali[sz]ation|er model)\b/i,
  ],
  ["array", /\b(arrays?|search(ing)?|sort(ing)?|strings?|two pointers?)\b/i],
  [
    "tree",
    /\b(trees?|graphs?|dsa|data structures?|linked lists?|heaps?|recursion)\b/i,
  ],
  [
    "network",
    /\b(networks?|deploy\w*|docker|cloud|devops|https?|apis?|servers?)\b/i,
  ],
  [
    "plot",
    /\b(statistics?|machine learning|ml|regression|probability|pandas|numpy)\b/i,
  ],
  [
    "page",
    /\b(html|css|react\w*|web|mern|javascript|js|front.?end|components?|forms?|hooks?|useeffect|usestate|dom|tailwind)\b/i,
  ],
  [
    "code",
    /\b(python|java|c\+\+|loops?|functions?|closures?|typescript|programming|oops?)\b/i,
  ],
];

/** Picks a drawing from the title, then from the course, then an open book. */
export function drawingFor(...titles: (string | undefined)[]): PlateDrawing {
  for (const title of titles) {
    const match = title && words.find(([, pattern]) => pattern.test(title));
    if (match) return match[0];
  }
  return "book";
}

export function PlateArt({
  drawing,
  className,
}: {
  drawing: PlateDrawing;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 160 120"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={className}
    >
      {drawings[drawing]}
    </svg>
  );
}

const titleSize = (title: string) =>
  title.length > 44
    ? "text-[clamp(1rem,5.6cqw,1.5rem)] tracking-[-0.025em]"
    : title.length > 20
      ? "text-[clamp(1.125rem,7.2cqw,1.875rem)] tracking-[-0.035em]"
      : "text-[clamp(1.375rem,10cqw,2.5rem)] tracking-[-0.045em]";

/** A cover made from a title, for courses and classes without a picture. */
export function Plate({
  title,
  course,
  tone,
  label,
  image,
  className,
  children,
}: {
  title: string;
  course?: string;
  tone: PlateTone;
  label?: React.ReactNode;
  /** A real picture replaces the drawing and the title. */
  image?: string | null;
  className?: string;
  children?: React.ReactNode;
}) {
  const [failed, setFailed] = React.useState(false);
  return (
    <div
      data-slot="plate"
      className={cn(
        "@container relative aspect-[16/10] w-full overflow-hidden rounded-xl",
        plateSurface[tone],
        className,
      )}
    >
      {image && !failed ? (
        <img
          src={image}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col p-[5cqw]">
          {label && (
            <span className="max-w-[55%] truncate text-[13px] leading-5 font-medium">
              {label}
            </span>
          )}
          <PlateArt
            drawing={drawingFor(title, course)}
            className="absolute top-[4.5cqw] right-[4.5cqw] w-[34%] opacity-90"
          />
          <span
            className={cn(
              "mt-auto line-clamp-3 pb-[0.08em] leading-[1.08] font-[650] text-balance break-words",
              titleSize(title),
            )}
          >
            {title}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
