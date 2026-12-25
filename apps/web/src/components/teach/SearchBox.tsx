import { Search } from "lucide-react";

import { cn } from "@tutly/utils";

export function SearchBox({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "bg-soft text-muted-foreground has-focus-visible:outline-ring flex h-10.5 items-center gap-2.5 rounded-full px-4 has-focus-visible:outline-2",
        className,
      )}
    >
      <Search aria-hidden className="size-4.25 shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        placeholder={label}
        className="placeholder:text-muted-foreground text-foreground w-full min-w-0 bg-transparent text-base outline-none! md:text-[0.90625rem]"
      />
    </label>
  );
}
