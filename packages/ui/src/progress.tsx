import * as React from "react";

import { cn } from "@tutly/utils";

/** Always write the same number in words next to it. */
export function Progress({
  value,
  max,
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  value: number;
  max: number;
  label: string;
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
        className="bg-progress h-full rounded-full"
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}
