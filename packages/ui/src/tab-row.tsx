"use client";

import * as React from "react";

import { cn } from "@tutly/utils";

import { Tabs, TabsList, TabsTrigger } from "./tabs";

export interface TabRowItem<Name extends string> {
  name: Name;
  label: string;
  count?: number;
}

/** Tabs that filter one list. On a phone the row runs to the edge and scrolls. */
export function TabRow<Name extends string>({
  tabs,
  value,
  onChange,
  label,
  quiet,
  className,
}: {
  tabs: readonly TabRowItem<Name>[];
  value: Name;
  onChange: (name: Name) => void;
  label: string;
  /** Grey instead of filled, for a second row on the same page. */
  quiet?: boolean;
  className?: string;
}) {
  const row = React.useRef<HTMLDivElement>(null);
  // On a phone the chosen tab may be outside the screen.
  React.useEffect(() => {
    const list = row.current?.getBoundingClientRect();
    const chosen = row.current
      ?.querySelector("[data-state=active]")
      ?.getBoundingClientRect();
    if (!list || !chosen) return;
    const hidden = chosen.right + 16 - list.right;
    if (hidden > 0) row.current!.scrollLeft += hidden;
    else if (chosen.left < list.left) row.current!.scrollLeft = 0;
  }, [value]);

  return (
    <Tabs
      value={value}
      onValueChange={(name) => onChange(name as Name)}
      className={cn(
        "max-w-full max-md:-mr-2.75 max-md:max-w-[calc(100%+0.6875rem)]",
        className,
      )}
    >
      <TabsList ref={row} aria-label={label} className="max-md:pr-4">
        {tabs.map(({ name, label: text, count }) => (
          <TabsTrigger
            key={name}
            value={name}
            className={cn(
              "shrink-0",
              quiet &&
                "data-[state=active]:bg-soft data-[state=active]:text-foreground",
            )}
          >
            {text}
            {count !== undefined && <TabCount>{count}</TabCount>}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

export const TabCount = ({ children }: { children: number }) => (
  <span className="ml-1.5 text-[0.8125rem] font-medium opacity-70">
    {children.toLocaleString("en-IN")}
  </span>
);
