import { cn } from "@tutly/utils";

/** Fills while the time passes. */
export function TimerRing({
  size,
  width,
  share,
  isQuiet,
  className,
  children,
}: {
  size: number;
  width: number;
  /** 0 to 1. */
  share: number;
  /** In a break, or while it is paused. */
  isQuiet?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const radius = (size - width) / 2;
  const around = 2 * Math.PI * radius;
  const circle = {
    cx: size / 2,
    cy: size / 2,
    r: radius,
    strokeWidth: width,
  };
  return (
    <span
      className={cn("relative grid shrink-0 place-items-center", className)}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        aria-hidden
        className="fill-none"
      >
        <circle
          {...circle}
          className={
            // On a grey pill the usual track cannot be seen.
            size < 50
              ? "stroke-[color-mix(in_srgb,var(--muted-foreground)_28%,var(--soft))]"
              : "stroke-(--track)"
          }
        />
        {share > 0 && (
          <circle
            {...circle}
            strokeLinecap="round"
            strokeDasharray={`${around * Math.min(1, share)} ${around}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className={cn(
              "transition-[stroke-dasharray] duration-1000 ease-linear motion-reduce:transition-none",
              isQuiet ? "stroke-muted-foreground" : "stroke-foreground",
            )}
          />
        )}
      </svg>
      {children && <span className="absolute">{children}</span>}
    </span>
  );
}
