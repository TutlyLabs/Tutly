"use client";

import * as React from "react";

import { cn } from "@tutly/utils";

import { ErrorState, NoAccess } from "./empty-state";
import { Skeleton } from "./skeleton";

export interface ChartPoint {
  label: string;
  value: number;
  /** Longer name for the tooltip and the screen-reader table. */
  title?: string;
}

const GHOST = [34, 52, 44, 68, 58, 82, 72, 94];
const GHOST_SHORT = [38, 54, 46, 70, 62, 88];

function niceMax(max: number) {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return (
    [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * step).find((n) => n >= max) ??
    max
  );
}

export function ColumnChart({
  points,
  label,
  format = (value) => value.toLocaleString(),
  unit,
  height = 168,
  className,
}: {
  points: ChartPoint[];
  label: string;
  format?: (value: number) => string;
  unit?: string;
  height?: number;
  className?: string;
}) {
  const [active, setActive] = React.useState<number | null>(null);
  const top = niceMax(Math.max(...points.map((p) => p.value), 0));
  const last = points.length - 1;
  const point = active === null ? undefined : points[active];

  return (
    <figure className={cn("m-0", className)}>
      <div
        tabIndex={0}
        role="group"
        aria-label={`${label}. Use the arrow keys to read each column.`}
        onKeyDown={(event) => {
          const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!move) return;
          event.preventDefault();
          setActive((i) => Math.min(last, Math.max(0, (i ?? last + 1) + move)));
        }}
        onFocus={() => setActive((i) => i ?? last)}
        onBlur={() => setActive(null)}
        onMouseLeave={() => setActive(null)}
        className="focus-visible:ring-ring relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:ring-offset-(--card)"
        style={{ height }}
      >
        {[0, 0.5, 1].map((at) => (
          <span
            key={at}
            aria-hidden
            className="border-border absolute inset-x-0 border-t"
            style={{ bottom: `calc(${at} * (100% - 34px) + 24px)` }}
          >
            <span className="text-muted-foreground bg-card absolute -top-2 right-0 pl-1.5 text-[11px] leading-4">
              {format(top * at)}
            </span>
          </span>
        ))}
        <div className="absolute inset-0 right-9 flex items-end gap-0.5">
          {points.map((p, i) => (
            <div
              key={`${p.label}-${i}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
              className="relative flex h-full flex-1 flex-col items-center justify-end"
            >
              <span
                className={cn(
                  "w-full max-w-6 rounded-t-[4px] transition-colors",
                  active === i || (active === null && i === last)
                    ? "bg-chart-1"
                    : "bg-chart-1/45",
                )}
                style={{
                  height: `calc(${p.value / top} * (100% - 34px))`,
                  minHeight: p.value > 0 ? 3 : 0,
                }}
              />
              <span
                className={cn(
                  "h-6 pt-1.5 text-[11px] leading-4 whitespace-nowrap",
                  active === i
                    ? "text-foreground font-medium"
                    : "text-muted-foreground",
                  points.length > 6 && i % 2 !== last % 2 && "max-sm:invisible",
                )}
              >
                {p.label}
              </span>
            </div>
          ))}
        </div>
        {point && active !== null && (
          <div
            aria-live="polite"
            className="bg-foreground text-background pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
            style={{
              left: `clamp(56px, calc((100% - 36px) * ${(active + 0.5) / points.length}), calc(100% - 64px))`,
              bottom: `calc(${point.value / top} * (100% - 34px) - 10px)`,
            }}
          >
            <span className="opacity-75">{point.title ?? point.label}</span>{" "}
            <span className="font-semibold">
              {format(point.value)}
              {unit && ` ${unit}`}
            </span>
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {points.map((p, i) => (
            <tr key={i}>
              <th scope="row">{p.title ?? p.label}</th>
              <td>{format(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** The outline of the chart that will be here once there is data. */
export function GhostColumns({
  height = 168,
  filled = 0,
  className,
}: {
  height?: number;
  filled?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("flex items-end gap-1 border-b", className)}
      style={{ height: height - 24, marginBottom: 24 }}
    >
      {GHOST_SHORT.map((h, i) => (
        <span key={i} className="flex h-full flex-1 items-end justify-center">
          <span
            className={cn(
              "w-full max-w-6 rounded-t-[4px]",
              i < filled
                ? "bg-chart-1"
                : "border-chart-rest bg-well border-[1.5px] border-b-0 border-dashed",
            )}
            style={{ height: `${h * 0.86}%` }}
          />
        </span>
      ))}
    </div>
  );
}

export type ChartState =
  | "ready"
  | "loading"
  | "empty"
  | "sparse"
  | "filtered"
  | "error"
  | "denied";

/** Keeps one height for a chart in every state, so nothing moves on load. */
export function ChartSlot({
  state,
  height = 168,
  title,
  description,
  action,
  onRetry,
  children,
}: {
  state: ChartState;
  height?: number;
  title?: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (state === "ready") return <>{children}</>;
  if (state === "loading") {
    return (
      <div
        aria-busy
        className="flex items-end gap-2"
        style={{ height: height - 24, marginBottom: 24 }}
      >
        {GHOST.map((h, i) => (
          <Skeleton
            key={i}
            className="mx-auto w-full max-w-6 rounded-t-[4px] rounded-b-none"
            style={{ height: `${h * 0.86}%` }}
          />
        ))}
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="flex items-center" style={{ minHeight: height }}>
        <ErrorState size="compact" onRetry={onRetry} />
      </div>
    );
  }
  if (state === "denied") {
    return (
      <div className="flex items-center" style={{ minHeight: height }}>
        <NoAccess size="compact" />
      </div>
    );
  }
  return (
    <div className="flex items-end gap-5" style={{ minHeight: height }}>
      <div className="min-w-0 flex-1 self-center py-2">
        <p className="text-foreground text-sm leading-5 font-medium">{title}</p>
        {description && (
          <p className="text-muted-foreground mt-1 max-w-[34ch] text-[13px] leading-5 text-pretty">
            {description}
          </p>
        )}
        {action && <div className="mt-3">{action}</div>}
      </div>
      <GhostColumns
        height={height}
        filled={state === "sparse" ? 1 : 0}
        className="w-[42%] max-w-80 shrink-0"
      />
    </div>
  );
}
