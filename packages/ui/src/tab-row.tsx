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
  return (
    <Tabs
      value={value}
      onValueChange={(name) => onChange(name as Name)}
      className={cn(
        "max-w-full max-md:-mr-4 max-md:max-w-[calc(100%+1rem)]",
        className,
      )}
    >
      <TabsList aria-label={label} className="max-md:pr-4">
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
    {children}
  </span>
);
