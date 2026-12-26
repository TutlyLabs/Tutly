import { cn } from "@tutly/utils";

const SIZE = 26;
const HALF_WIDTH = 3;
const RADIUS = (SIZE - HALF_WIDTH) / 2;
const AROUND = 2 * Math.PI * RADIUS;

/** The ring of a todo: open, partly filled while its steps get done, ticked. */
export function Ring({
  isOn,
  share = 0,
  className,
}: {
  isOn: boolean;
  /** 0 to 1, for a count that is not full yet. */
  share?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden
      className={cn("size-6.5 shrink-0 fill-none", className)}
    >
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={share > 0 ? RADIUS : SIZE / 2 - 1}
        strokeWidth={share > 0 ? HALF_WIDTH : 2}
        className={cn(
          "transition-[stroke] duration-150",
          share > 0
            ? "stroke-[color-mix(in_srgb,var(--muted-foreground)_30%,var(--background))]"
            : "stroke-[color-mix(in_srgb,var(--muted-foreground)_45%,var(--background))]",
        )}
      />
      {share > 0 && (
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeWidth={HALF_WIDTH}
          strokeLinecap="round"
          strokeDasharray={`${AROUND * Math.min(1, share)} ${AROUND}`}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          className="stroke-foreground transition-[stroke-dasharray] duration-200"
        />
      )}
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={SIZE / 2}
        className={cn(
          "fill-foreground origin-center transition-transform duration-200 ease-[cubic-bezier(.2,.8,.3,1.2)]",
          isOn ? "scale-100" : "scale-0",
        )}
      />
      <path
        d="M8 13.4l3.4 3.4L18 10"
        pathLength={1}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(
          "stroke-background [stroke-dasharray:1]",
          isOn
            ? "transition-[stroke-dashoffset] delay-75 duration-200 [stroke-dashoffset:0]"
            : "[stroke-dashoffset:1]",
        )}
      />
    </svg>
  );
}

export function Tick({
  isOn,
  share,
  label,
  onChange,
  className,
}: {
  isOn: boolean;
  share?: number;
  /** The name of the todo. */
  label: string;
  onChange: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isOn ? true : share ? "mixed" : false}
      aria-label={label}
      onClick={onChange}
      className={cn(
        "relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full transition-transform duration-150 after:absolute after:-inset-1 active:scale-90",
        className,
      )}
    >
      <Ring isOn={isOn} share={share} />
    </button>
  );
}
