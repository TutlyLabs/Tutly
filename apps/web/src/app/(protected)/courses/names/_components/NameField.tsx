import { useRef } from "react";

import { cn } from "@tutly/utils";

const MAX_NAME = 200;

/** Saves on Enter, which also goes to the next one, and when it is left. */
export function NameField({
  name,
  label,
  onSave,
  onNext,
}: {
  /** Empty without a name. */
  name: string;
  label: string;
  onSave: (name: string) => void;
  onNext: () => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const leave = () => {
    const input = field.current;
    if (!input) return;
    const value = input.value.trim();
    // A name can be changed, but not taken away.
    input.value = value || name;
    if (value && value !== name) onSave(value);
  };
  return (
    <div className="group relative max-md:col-span-2">
      <input
        ref={field}
        defaultValue={name}
        aria-label={label}
        placeholder="What was it about?"
        maxLength={MAX_NAME}
        enterKeyHint="next"
        autoComplete="off"
        onBlur={leave}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            onNext();
          }
          if (event.key === "Escape") {
            event.currentTarget.value = name;
            event.currentTarget.blur();
          }
        }}
        className={cn(
          "text-item placeholder:text-muted-foreground bg-panel focus:bg-background focus:ring-foreground hover:bg-soft h-11.5 w-full truncate rounded-xl px-3.5 transition-colors duration-150 outline-none ring-inset placeholder:font-normal focus:ring-2 max-md:text-base md:focus:pr-16",
          name && "bg-transparent",
        )}
      />
      <span
        aria-hidden
        className="text-small pointer-events-none absolute inset-y-0 right-3.5 hidden items-center font-medium md:group-focus-within:flex"
      >
        Enter
      </span>
    </div>
  );
}
