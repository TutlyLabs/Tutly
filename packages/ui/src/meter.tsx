import * as React from "react";

import { cn } from "@tutly/utils";

import type { Tone } from "./tone";
import { toneFill } from "./tone";

const share = (value: number, max: number) =>
  max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

export function percent(value: number, max: number) {
  return Math.round(share(value, max));
}

export function Meter({
  value,
  max,
  label,
  tone = "info",
  className,
  trackClassName,
  barClassName,
}: {
  value: number;
  max: number;
  label: string;
  tone?: Tone;
  className?: string;
  trackClassName?: string;
  barClassName?: string;
}) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn(
        "bg-chart-rest h-2 w-full overflow-hidden rounded-full",
        trackClassName,
        className,
      )}
    >
      <div
        className={cn(
          "h-full w-full origin-left rounded-full transition-transform duration-500",
          toneFill[tone],
          barClassName,
        )}
        style={{ transform: `translateX(${share(value, max) - 100}%)` }}
      />
    </div>
  );
}

export interface MeterPart {
  label: string;
  value: number;
  tone: Tone;
}

/** One whole split into parts, with a surface gap between them. */
export function SplitMeter({
  parts,
  label,
  className,
}: {
  parts: MeterPart[];
  label: string;
  className?: string;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div
      role="img"
      aria-label={`${label}: ${parts.map((p) => `${p.value} ${p.label}`).join(", ")}`}
      className={cn("flex h-2 w-full gap-0.5", className)}
    >
      {total === 0 ? (
        <span className="bg-chart-rest h-full flex-1 rounded-full" />
      ) : (
        parts
          .filter((part) => part.value > 0)
          .map((part) => (
            <span
              key={part.label}
              className={cn(
                "h-full min-w-1 first:rounded-l-full last:rounded-r-full",
                toneFill[part.tone],
              )}
              style={{ flexGrow: part.value, flexBasis: 0 }}
            />
          ))
      )}
    </div>
  );
}

/** One segment per unit of a course, sized by how much the unit holds. */
export function UnitMeter({
  units,
  label,
  className,
  trackClassName,
  barClassName,
}: {
  units: { id: string; done: number; total: number }[];
  label: string;
  className?: string;
  trackClassName?: string;
  barClassName?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("flex h-2 w-full gap-1", className)}
    >
      {units.map((unit) => (
        <span
          key={unit.id}
          className={cn(
            "bg-chart-rest h-full min-w-2 overflow-hidden rounded-full",
            trackClassName,
          )}
          style={{ flexGrow: Math.max(1, unit.total), flexBasis: 0 }}
        >
          <span
            className={cn(
              "bg-foreground block h-full w-full rounded-full",
              barClassName,
            )}
            style={{
              transform: `translateX(${share(unit.done, unit.total) - 100}%)`,
            }}
          />
        </span>
      ))}
    </div>
  );
}
