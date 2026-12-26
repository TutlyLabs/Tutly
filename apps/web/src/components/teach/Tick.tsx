import { Check } from "lucide-react";

import { cn } from "@tutly/utils";

/** A round check box for rows, as large as the mark of a row. */
export function Tick({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="grid size-10 shrink-0 place-items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "peer-focus-visible:outline-ring grid size-6 place-items-center rounded-full outline-offset-2 transition-colors duration-150 peer-focus-visible:outline-2",
          checked
            ? "bg-primary text-primary-foreground"
            : "inset-ring-input inset-ring-[1.5px]",
        )}
      >
        {checked && <Check className="size-3.5 stroke-3" />}
      </span>
    </span>
  );
}
