"use client";

import * as React from "react";
import { Search, X } from "lucide-react";

import { cn } from "@tutly/utils";

export function SearchField({
  value,
  onValueChange,
  label,
  placeholder,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search
        aria-hidden
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
      />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onValueChange("");
          }
        }}
        className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 dark:bg-well h-9 w-full rounded-lg border pr-9 pl-9 text-base outline-none focus-visible:ring-[3px] md:text-sm [&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onValueChange("");
            ref.current?.focus();
          }}
          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring absolute top-1 right-1 grid size-7 cursor-pointer place-items-center rounded-md outline-none focus-visible:ring-2"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
