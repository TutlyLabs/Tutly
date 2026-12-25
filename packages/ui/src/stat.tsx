import * as React from "react";

import { cn } from "@tutly/utils";

import { Skeleton } from "./skeleton";

/** A row of figures separated by hairlines rather than boxes. */
export function StatGroup({ className, ...props }: React.ComponentProps<"dl">) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:gap-0 [&>div]:sm:flex-1 [&>div+div]:sm:border-l [&>div+div]:sm:pl-6",
        className,
      )}
      {...props}
    />
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  className,
}: {
  label: string;
  /** `null` means there is nothing to measure yet; it never prints a zero. */
  value: React.ReactNode | null;
  unit?: string;
  hint?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <dt className="text-muted-foreground text-[13px] leading-5">{label}</dt>
      <dd className="text-figure text-foreground mt-1">
        {value === null ? (
          <span
            aria-hidden
            className="bg-chart-rest mt-[15px] mb-[14px] block h-[3px] w-7 rounded-full"
          />
        ) : (
          <>
            {value}
            {unit && (
              <span className="text-muted-foreground ml-1 text-base font-medium tracking-normal">
                {unit}
              </span>
            )}
          </>
        )}
      </dd>
      {hint && (
        <dd className="text-muted-foreground mt-1 text-xs leading-4">{hint}</dd>
      )}
    </div>
  );
}

export function StatSkeleton({ hint = true }: { hint?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      <Skeleton className="my-1 h-3 w-20" />
      <Skeleton className="mt-1.5 mb-0.5 h-6 w-16" />
      {hint && <Skeleton className="mt-1.5 mb-0.5 h-2.5 w-24" />}
    </div>
  );
}
