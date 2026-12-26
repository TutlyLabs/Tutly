import { Check } from "lucide-react";

import { cn } from "@tutly/utils";

/** A row that is chosen with a tap anywhere on it. */
export function ChoiceRow({
  title,
  detail,
  lead,
  checked,
  onChange,
}: {
  title: string;
  detail: string;
  /** A picture between the tick and the name. */
  lead?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-3.5 rounded-lg py-3.25">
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
        {lead}
        <span className="min-w-0">
          <span className="text-item block truncate">{title}</span>
          <span className="text-muted-foreground text-small block truncate">
            {detail}
          </span>
        </span>
      </label>
    </li>
  );
}
