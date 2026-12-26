"use client";

import { useState } from "react";

import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

/**
 * A list that stops early until "All 8" is pressed. What waits carries
 * `group-data-[all=false]/list:hidden`, or the same only for phones.
 */
export function Expandable({
  total,
  className,
  children,
}: {
  total: number;
  /** For the button, such as `md:hidden` when only a phone stops early. */
  className?: string;
  children: React.ReactNode;
}) {
  const [showsAll, setShowsAll] = useState(false);
  return (
    <div data-all={showsAll} className="group/list">
      {children}
      {!showsAll && (
        <Button
          variant="secondary"
          className={cn("mt-4 max-md:w-full", className)}
          onClick={() => setShowsAll(true)}
        >
          All {total}
        </Button>
      )}
    </div>
  );
}
