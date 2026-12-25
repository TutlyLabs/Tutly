import * as React from "react";

import { cn } from "@tutly/utils";

import type { PlateTone } from "./plate";
import { plateSurface } from "./plate";

const SOLID = "currentColor";
const GROUND = "var(--plate)";

const scenes = {
  planner: [
    "slate",
    <>
      <rect x={52} y={34} width={96} height={78} rx={12} />
      <path d="M52 56h96M76 26v15M124 26v15" />
      <path d="M68 72h14M94 72h14M120 72h14M68 92h14" />
      <rect x={92} y={82} width={20} height={20} rx={5} fill={SOLID} />
    </>,
  ],
  papers: [
    "clay",
    <>
      <path d="M64 38 116 28a8 8 0 0 1 9 6l1 5" />
      <rect x={60} y={40} width={76} height={74} rx={10} fill={GROUND} />
      <path d="M76 60h44M76 76h44M76 92h22" />
      <circle cx={134} cy={102} r={15} fill={SOLID} />
      <path d="m127 102 5 5 9-10" stroke={GROUND} />
    </>,
  ],
  shelf: [
    "sand",
    <>
      <path d="M44 112h112" />
      <rect x={58} y={42} width={20} height={70} rx={4} />
      <rect x={78} y={52} width={18} height={60} rx={4} fill={SOLID} />
      <rect x={96} y={36} width={22} height={76} rx={4} />
      <path d="m124 50 16-5 18 62-16 5z" />
      <path d="M104 52h6M65 58h6" />
    </>,
  ],
  cohort: [
    "sage",
    <>
      <circle cx={100} cy={54} r={15} fill={SOLID} />
      <path d="M74 112c0-18 11-28 26-28s26 10 26 28" />
      <circle cx={58} cy={66} r={11} />
      <path d="M38 112c0-14 8-22 20-22 4 0 7 1 10 3" />
      <circle cx={142} cy={66} r={11} />
      <path d="M162 112c0-14-8-22-20-22-4 0-7 1-10 3" />
    </>,
  ],
  tray: [
    "sage",
    <>
      <path d="M48 78 62 40h76l14 38v30a8 8 0 0 1-8 8H56a8 8 0 0 1-8-8z" />
      <path d="M48 78h30l7 14h30l7-14h30" />
      <path d="m88 58 9 9 17-19" strokeWidth={5} />
    </>,
  ],
  lens: [
    "slate",
    <>
      <path d="M50 44h34M50 62h22M50 80h26M50 98h40" />
      <circle cx={112} cy={64} r={27} fill={GROUND} />
      <path d="m132 85 20 20" strokeWidth={7} />
      <path d="M102 64h20" />
    </>,
  ],
  unplugged: [
    "clay",
    <>
      <path d="M36 82h26" />
      <path d="M62 66h22v32H62zM84 74h12M84 90h12" />
      <path d="M116 66h20a16 16 0 0 1 0 32h-20z" fill={SOLID} />
      <path d="M152 82h14" />
      <path d="m102 40 4 10M116 38l-4 11M92 48l7 6" />
    </>,
  ],
  shield: [
    "plum",
    <>
      <path d="M100 26c-12 9-25 12-38 11v35c0 22 15 36 38 45 23-9 38-23 38-45V37c-13 1-26-2-38-11z" />
      <rect x={84} y={66} width={32} height={26} rx={6} fill={SOLID} />
      <path d="M91 66v-7a9 9 0 0 1 18 0v7" />
    </>,
  ],
  recording: [
    "slate",
    <>
      <rect x={44} y={34} width={112} height={72} rx={12} />
      <path d="M90 56v28l24-14z" fill={SOLID} />
      <path d="M44 118h112" />
      <circle cx={78} cy={118} r={5} fill={GROUND} />
    </>,
  ],
  podium: [
    "sand",
    <>
      <path d="M44 114V84h36V54h40v42h36v18z" />
      <path d="M80 84v30M120 96v18" />
      <path d="M96 72l6-5v24" strokeWidth={4} />
      <circle cx={100} cy={36} r={9} fill={SOLID} />
    </>,
  ],
  notes: [
    "clay",
    <>
      <path d="M58 32h70a10 10 0 0 1 10 10v44l-26 28H58a10 10 0 0 1-10-10V42a10 10 0 0 1 10-10z" />
      <path d="M112 114V96a10 10 0 0 1 10-10h16" />
      <path d="M66 54h52M66 70h52M66 86h26" />
      <path d="M146 34l10 10-30 30-13 3 3-13z" fill={SOLID} />
    </>,
  ],
  thread: [
    "plum",
    <>
      <path d="M44 42a10 10 0 0 1 10-10h58a10 10 0 0 1 10 10v28a10 10 0 0 1-10 10H78L60 96V80h-6a10 10 0 0 1-10-10z" />
      <path d="M62 50h42M62 63h24" />
      <path
        d="M134 56h12a10 10 0 0 1 10 10v28a10 10 0 0 1-10 10h-4v14l-17-14h-23"
        fill="none"
      />
      <circle cx={138} cy={80} r={4} fill={SOLID} />
    </>,
  ],
} satisfies Record<string, [PlateTone, React.ReactNode]>;

export type IllustrationName = keyof typeof scenes;

/** One drawing of the thing that is missing, on the paper of a course cover. */
export function Illustration({
  name,
  tone,
  className,
}: {
  name: IllustrationName;
  tone?: PlateTone;
  className?: string;
}) {
  const [ownTone, scene] = scenes[name];
  return (
    <span
      aria-hidden
      className={cn(
        "block w-40 overflow-hidden rounded-2xl",
        plateSurface[tone ?? ownTone],
        className,
      )}
    >
      <svg
        viewBox="0 0 200 144"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
        className="block h-auto w-full"
      >
        {scene}
      </svg>
    </span>
  );
}
