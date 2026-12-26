import { cn } from "@tutly/utils";

/** One part at a time, where there is no room for all of them. */
export function PhoneTabs<Name extends string>({
  label,
  tabs,
  value,
  onChange,
  className,
}: {
  label: string;
  tabs: readonly { name: Name; label: string }[];
  value: Name;
  onChange: (name: Name) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        className="bg-soft flex rounded-full p-0.75"
      >
        {tabs.map((tab) => (
          <button
            key={tab.name}
            type="button"
            role="tab"
            aria-selected={tab.name === value}
            onClick={() => onChange(tab.name)}
            className={cn(
              "text-muted-foreground text-small h-9 min-w-0 flex-1 cursor-pointer truncate rounded-full px-3 font-medium",
              tab.name === value &&
                "bg-raised text-foreground dark:bg-track shadow-[0_1px_2px_#00000014]",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}
