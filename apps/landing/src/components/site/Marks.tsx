import type { ReactNode, SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { draw?: "load" | "scroll" | "none" };

function cls(draw: Props["draw"]) {
  if (draw === "load") return "pen-stroke pen-draw";
  if (draw === "none") return "pen-stroke";
  return "pen-stroke pen-scroll";
}

export function Arrow(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

export function Check(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M3 8.5l3.2 3.2L13 5" />
    </svg>
  );
}

export function GitHubMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="currentColor"
      aria-hidden
      {...props}
    >
      <path d="M8 .2a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.88.87 2.33.66.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 .2Z" />
    </svg>
  );
}

export function PenCircle({ draw, ...props }: Props) {
  return (
    <svg viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden {...props}>
      <path
        className={cls(draw)}
        pathLength={1}
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
        d="M62 6C30 3 6 14 5 31c-1 17 24 25 57 24 31-1 54-10 54-26C116 13 92 5 52 8"
      />
    </svg>
  );
}

export function PenUnderline({ draw, ...props }: Props) {
  return (
    <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden {...props}>
      <path
        className={cls(draw)}
        pathLength={1}
        strokeWidth="3"
        vectorEffect="non-scaling-stroke"
        d="M3 9c30-5 62-6 96-4 34 1 66 2 98-2"
      />
    </svg>
  );
}

export function PenTick({ draw, ...props }: Props) {
  return (
    <svg viewBox="0 0 40 36" aria-hidden {...props}>
      <path
        className={cls(draw)}
        pathLength={1}
        strokeWidth="3.5"
        d="M4 20c4 3 7 7 9 12C19 18 27 9 37 3"
      />
    </svg>
  );
}

export function PenArrow({ draw, ...props }: Props) {
  return (
    <svg viewBox="0 0 70 50" aria-hidden {...props}>
      <path
        className={cls(draw)}
        pathLength={1}
        strokeWidth="2.25"
        d="M66 6C48 4 22 12 8 40M6 26l2 15 14-6"
      />
    </svg>
  );
}

export function PenStrike({ draw, ...props }: Props) {
  return (
    <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden {...props}>
      <path
        className={cls(draw)}
        pathLength={1}
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
        d="M2 7c40-4 70 3 104-1 32-3 60 2 92-2"
      />
    </svg>
  );
}

export function Underlined({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      {children}
      <PenUnderline className="absolute -bottom-[0.12em] left-0 h-[0.22em] w-full" />
    </span>
  );
}
