"use client";

import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { cn } from "@tutly/utils";

const SHOW_AFTER = 120;

/** Shows only while something new is on its way, never for background polling. */
export default function TopProgress() {
  const loading = useIsFetching({
    predicate: (query) => query.state.data === undefined,
  });
  const saving = useIsMutating();
  const busy = loading + saving > 0;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!busy) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER);
    return () => clearTimeout(timer);
  }, [busy]);

  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[100] h-0.5 overflow-hidden transition-opacity duration-200",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      {visible && (
        <div className="animate-shimmer via-primary h-full w-full -translate-x-full bg-linear-to-r from-transparent to-transparent" />
      )}
    </div>
  );
}
