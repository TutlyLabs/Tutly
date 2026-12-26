"use client";

import { cn } from "@tutly/utils";

import { Button } from "./button";
import { SaidHere } from "./said-here";
import { useOffline } from "./use-offline";

/** For one part of a page that failed. The rest of the page stays. */
export function LoadError({
  onRetry,
  className,
}: {
  onRetry: () => void;
  className?: string;
}) {
  const isOffline = useOffline(onRetry);
  return (
    <div
      data-slot="panel"
      role="alert"
      className={cn(
        "bg-panel rounded-box flex min-h-23 flex-wrap items-center justify-between gap-3 px-5 py-4",
        className,
      )}
    >
      <SaidHere />
      <p>{isOffline ? "This loads when you are back." : "Could not load."}</p>
      {!isOffline && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
