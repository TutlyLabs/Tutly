import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";

export interface SubTab<Name extends string> {
  name: Name;
  label: string;
  count?: number;
}

/** A second row of tabs on the same page, grey instead of filled. */
export function SubTabs<Name extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly SubTab<Name>[];
  value: Name;
  onChange: (name: Name) => void;
  label: string;
}) {
  return (
    <Tabs value={value} onValueChange={(name) => onChange(name as Name)}>
      <TabsList aria-label={label} className="max-w-full">
        {tabs.map(({ name, label: text, count }) => (
          <TabsTrigger
            key={name}
            value={name}
            className="data-[state=active]:bg-soft data-[state=active]:text-foreground"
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
