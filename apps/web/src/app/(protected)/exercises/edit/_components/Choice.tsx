import { ChevronDown } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { cn } from "@tutly/utils";

/** One of a few, as a field or as a value in a list of facts. */
export function Choice<Value extends string>({
  value,
  options,
  onChange,
  label,
  id,
  isPlain,
}: {
  value: Value;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  label: string;
  id?: string;
  /** Only the words, for a list of facts. */
  isPlain?: boolean;
}) {
  const chosen = options.find((option) => option.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        id={id}
        aria-label={`${label}: ${chosen?.label ?? ""}`}
        className={cn(
          "flex cursor-pointer items-center gap-2 text-left outline-none",
          isPlain
            ? "focus-visible:ring-ring hover:text-muted-foreground max-w-44 rounded font-semibold focus-visible:ring-2"
            : "bg-panel focus-visible:outline-foreground h-11 w-full justify-between rounded-[0.875rem] px-3.5 focus-visible:outline-2 focus-visible:-outline-offset-2",
        )}
      >
        <span className="truncate">{chosen?.label}</span>
        <ChevronDown className="text-muted-foreground size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={isPlain ? "end" : "start"}
        className="max-h-80 min-w-48 overflow-y-auto"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as Value)}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
