import * as React from "react";

import { cn } from "@tutly/utils";

const TONES = {
  ink: "bg-foreground",
  passed: "bg-success",
  /** Amber, for the one thing on the screen that is happening now. */
  now: "bg-now",
};

/** Always write the same number in words next to it. */
export function Progress({
  value,
  max,
  label,
  tone = "ink",
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  value: number;
  max: number;
  label: string;
  tone?: keyof typeof TONES;
}) {
  const share = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("bg-track h-1.5 overflow-hidden rounded-full", className)}
      {...props}
    >
      <div
        className={cn("h-full rounded-full", TONES[tone])}
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}
