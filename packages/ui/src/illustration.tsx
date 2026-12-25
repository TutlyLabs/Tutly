import * as React from "react";

import { cn } from "@tutly/utils";

const LINE = "var(--art-line)";
const PAPER = "var(--art-paper)";
const TINT = "var(--art-tint)";
const TONE = "var(--art-tone)";
const INK = "var(--art-ink)";
const LAMP = "var(--lamp)";

/** Sun by day, crescent moon in the evening theme. */
function Sky({ x, y, r }: { x: number; y: number; r: number }) {
  const cut = r * 0.62;
  return (
    <g stroke="none" fill={LAMP}>
      <circle cx={x} cy={y} r={r} className="dark:hidden" />
      <path
        className="hidden dark:block"
        d={`M${x + r * 0.35} ${y - r * 0.94}A${r} ${r} 0 1 0 ${x + r * 0.94} ${y + r * 0.35}A${r - cut * 0.28} ${r - cut * 0.28} 0 0 1 ${x + r * 0.35} ${y - r * 0.94}Z`}
      />
    </g>
  );
}

const Ground = ({ from = 24, to = 176, y = 124 }) => (
  <path d={`M${from} ${y}H${to}`} />
);

const scenes = {
  planner: (
    <>
      <Sky x={144} y={42} r={24} />
      <rect x={44} y={38} width={104} height={86} rx={12} fill={PAPER} />
      <path
        d="M44 50a12 12 0 0 1 12-12h80a12 12 0 0 1 12 12v10H44z"
        fill={TONE}
      />
      <path d="M70 31v13M122 31v13" />
      <g stroke="none" fill={TINT}>
        {[0, 1, 2, 3].map((c) =>
          [0, 1].map((r) => (
            <rect
              key={`${c}${r}`}
              x={56 + c * 21}
              y={71 + r * 22}
              width={16}
              height={16}
              rx={4}
            />
          )),
        )}
      </g>
      <rect x={98} y={93} width={16} height={16} rx={4} strokeDasharray="3 4" />
      <Ground />
    </>
  ),
  papers: (
    <>
      <Sky x={58} y={44} r={22} />
      <rect
        x={66}
        y={34}
        width={66}
        height={86}
        rx={9}
        fill={TONE}
        transform="rotate(9 99 77)"
      />
      <rect x={62} y={34} width={68} height={90} rx={9} fill={PAPER} />
      <path d="M76 54h28M76 67h40M76 80h32" stroke={TONE} />
      <circle cx={126} cy={104} r={17} fill={INK} stroke={PAPER} />
      <path d="m118.5 104.5 5.5 5.5 10-11" stroke={PAPER} />
      <Ground />
    </>
  ),
  shelf: (
    <>
      <Sky x={146} y={56} r={18} />
      <rect x={48} y={52} width={19} height={72} rx={4} fill={TONE} />
      <rect x={67} y={40} width={16} height={84} rx={4} fill={PAPER} />
      <rect x={83} y={60} width={22} height={64} rx={4} fill={INK} />
      <path d="M53 66h9M53 73h9M88 76h12" stroke={PAPER} />
      <path d="M72 54v18" stroke={TONE} />
      <rect
        x={110}
        y={52}
        width={17}
        height={74}
        rx={4}
        fill={TINT}
        transform="rotate(-14 118 124)"
      />
      <path d="M136 124v-20h20v20" fill={PAPER} />
      <path d="M146 104V74" />
      <Ground />
    </>
  ),
  cohort: (
    <>
      <Sky x={100} y={56} r={34} />
      <path d="M36 124v-9a21 21 0 0 1 42 0v9z" fill={TONE} />
      <circle cx={57} cy={79} r={12} fill={PAPER} />
      <path d="M122 124v-9a21 21 0 0 1 42 0v9z" fill={TINT} />
      <circle cx={143} cy={79} r={12} fill={PAPER} />
      <path d="M71 124v-10a29 29 0 0 1 58 0v10z" fill={INK} />
      <circle cx={100} cy={66} r={16} fill={PAPER} />
      <path d="m100 37 28 11-28 11-28-11z" fill={LINE} />
      <path d="M122 51v13" />
      <Ground />
    </>
  ),
  tray: (
    <>
      <Sky x={146} y={46} r={20} />
      <rect
        x={72}
        y={30}
        width={56}
        height={58}
        rx={8}
        fill={PAPER}
        transform="rotate(-6 100 60)"
      />
      <path d="M84 50l28-3M85 61l20-2" stroke={TONE} />
      <path
        d="M42 84h32l7 13h38l7-13h32l-7 34a8 8 0 0 1-8 6H57a8 8 0 0 1-8-6z"
        fill={TONE}
      />
      <Ground />
    </>
  ),
  lens: (
    <>
      <Sky x={48} y={42} r={16} />
      <g fill={TINT} stroke="none">
        <rect x={38} y={62} width={34} height={26} rx={7} />
        <rect x={38} y={94} width={34} height={26} rx={7} />
        <rect x={78} y={94} width={34} height={26} rx={7} />
      </g>
      <circle cx={114} cy={66} r={34} fill={PAPER} />
      <path d="M100 66h28" stroke={TONE} strokeDasharray="2 7" />
      <path d="m139 91 22 23" strokeWidth={8} stroke={INK} />
      <Ground />
    </>
  ),
  unplugged: (
    <>
      <path d="M24 84h26" stroke={INK} strokeWidth={4} />
      <path
        d="M50 62h20a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H50z"
        fill={TONE}
      />
      <path d="M80 75h12M80 93h12" strokeWidth={4} />
      <path
        d="M150 62h-20a10 10 0 0 0-10 10v24a10 10 0 0 0 10 10h20z"
        fill={PAPER}
      />
      <path d="M150 84h26" stroke={INK} strokeWidth={4} />
      <path
        d="M106 48V34M92 52l-8-11M120 52l8-11"
        stroke={LAMP}
        strokeWidth={4}
      />
    </>
  ),
  shield: (
    <>
      <Sky x={142} y={44} r={22} />
      <path
        d="M100 26c13 8 27 11 42 11v32c0 27-18 43-42 53-24-10-42-26-42-53V37c15 0 29-3 42-11z"
        fill={TONE}
      />
      <path
        d="M100 40c9 5 19 7 30 8v22c0 19-12 31-30 39-18-8-30-20-30-39V48c11-1 21-3 30-8z"
        fill={PAPER}
        stroke="none"
      />
      <circle cx={100} cy={68} r={8} fill={INK} stroke="none" />
      <path d="M100 72v16" stroke={INK} strokeWidth={6} />
    </>
  ),
  recording: (
    <>
      <Sky x={146} y={38} r={20} />
      <rect x={40} y={34} width={112} height={74} rx={12} fill={PAPER} />
      <path d="M40 90h112" />
      <circle cx={96} cy={62} r={17} fill={INK} stroke="none" />
      <path d="M91 54v16l13-8z" fill={PAPER} stroke={PAPER} />
      <path d="M52 99h22M84 99h56" stroke={TONE} />
      <path d="M78 124h36M96 108v16" />
    </>
  ),
  podium: (
    <>
      <Sky x={100} y={36} r={18} />
      <path d="M78 124V68a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v56z" fill={INK} />
      <path d="M36 124V90a6 6 0 0 1 6-6h36v40z" fill={TONE} />
      <path d="M122 124V98h36a6 6 0 0 1 6 6v20z" fill={PAPER} />
      <path d="M96 78l5-4v20" stroke={PAPER} />
      <Ground />
    </>
  ),
  notes: (
    <>
      <Sky x={54} y={46} r={18} />
      <path
        d="M58 40a8 8 0 0 1 8-8h64a8 8 0 0 1 8 8v84H66a8 8 0 0 1-8-8z"
        fill={PAPER}
      />
      <path d="M70 32v92" />
      <path d="M82 52h42M82 66h34M82 80h22" stroke={TONE} />
      <path d="m112 108 4-14 32-32 10 10-32 32z" fill={INK} stroke={LINE} />
      <Ground />
    </>
  ),
  thread: (
    <>
      <Sky x={148} y={40} r={18} />
      <path
        d="M84 82a9 9 0 0 1 9-9h58a9 9 0 0 1 9 9v22a9 9 0 0 1-9 9h-5v12l-14-12H93a9 9 0 0 1-9-9z"
        fill={TONE}
      />
      <path
        d="M36 40a10 10 0 0 1 10-10h66a10 10 0 0 1 10 10v32a10 10 0 0 1-10 10H68L50 97V82h-4a10 10 0 0 1-10-10z"
        fill={PAPER}
      />
      <path d="M52 49h54M52 63h34" stroke={TONE} />
    </>
  ),
} satisfies Record<string, React.ReactNode>;

export type IllustrationName = keyof typeof scenes;

export function Illustration({
  name,
  className,
}: {
  name: IllustrationName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 200 140"
      fill="none"
      stroke={LINE}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("h-28 w-40", className)}
    >
      {scenes[name]}
    </svg>
  );
}

/** Wide scene for a first visit, when the whole page is empty. */
export function WelcomeScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 440 260"
      fill="none"
      stroke={LINE}
      strokeWidth={2.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("h-auto w-full", className)}
    >
      <rect x={118} y={18} width={164} height={148} rx={18} fill={TINT} />
      <g stroke="none">
        <path
          d="M119.5 128c20-26 40-26 58-8s42 22 104-20v48a16 16 0 0 1-16 16H135.5a16 16 0 0 1-16-16z"
          fill={TONE}
        />
      </g>
      <Sky x={241} y={56} r={24} />
      <rect x={118} y={18} width={164} height={148} rx={18} />
      <path d="M200 18v148M118 92h164" strokeWidth={2.25} />
      <path d="M52 34h38v42L71 90 52 76z" fill={INK} />
      <path d="M62 50h18M62 60h12" stroke={PAPER} />
      <path d="M18 214h404" strokeWidth={4} />
      <path d="M46 214v34M394 214v34" />
      <path d="M166 146a8 8 0 0 1 8-8h92a8 8 0 0 1 8 8v58H166z" fill={PAPER} />
      <path d="M150 204h140l6 10H144z" fill={TONE} />
      <path
        d="m206 162-10 9 10 9M234 162l10 9-10 9M224 157l-8 28"
        stroke={INK}
      />
      <rect x={312} y={196} width={74} height={18} rx={4} fill={INK} />
      <rect x={320} y={179} width={62} height={17} rx={4} fill={PAPER} />
      <rect x={314} y={163} width={58} height={16} rx={4} fill={TONE} />
      <path d="M324 205h22M330 187.5h16" stroke={PAPER} />
      <path d="M330 187.5h16" stroke={TONE} />
      <path
        d="M343 163v-9M343 154c-9-1-15-8-15-18 10 0 15 7 15 18zM343 150c7-1 13-7 13-16-8 0-13 6-13 16z"
        fill={TINT}
      />
      <path d="M72 214v-24h34v24z" fill={PAPER} />
      <path d="M106 196h7a6 6 0 0 1 0 12h-7" />
      <path d="M82 180c0-6 6-6 6-12M94 180c0-6 6-6 6-12" stroke={TONE} />
    </svg>
  );
}
