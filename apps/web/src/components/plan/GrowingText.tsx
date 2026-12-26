import { useLayoutEffect, useRef } from "react";

import { cn } from "@tutly/utils";

/** Text that can be edited where it stands: a line below it, not a box. */
export const FIELD =
  "outline-none! focus-visible:shadow-[0_1.5px_0_var(--ring)]";

/** A text field as high as its text. */
export function GrowingText({
  className,
  value,
  onText,
  ...props
}: Omit<React.ComponentProps<"textarea">, "value" | "onChange"> & {
  value: string;
  onText: (text: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.style.height = "0";
    element.style.height = `${element.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={field}
      rows={1}
      value={value}
      onChange={(event) => onText(event.target.value)}
      className={cn(
        "placeholder:text-muted-foreground block w-full resize-none overflow-hidden bg-transparent",
        FIELD,
        className,
      )}
      {...props}
    />
  );
}
