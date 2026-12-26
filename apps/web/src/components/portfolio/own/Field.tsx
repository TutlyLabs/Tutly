"use client";

import { useId } from "react";

import { Input } from "@tutly/ui/input";
import { Textarea } from "@tutly/ui/textarea";

/** A label, a field and at most one line of help. */
export function Field({
  label,
  hint,
  value,
  onChange,
  rows,
  ...props
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  /** More than one line. */
  rows?: number;
} & Pick<
  React.ComponentProps<"input">,
  "placeholder" | "maxLength" | "required" | "type" | "inputMode" | "autoFocus"
>) {
  const id = useId();
  const shared = {
    id,
    value,
    placeholder: props.placeholder,
    maxLength: props.maxLength,
    required: props.required,
    autoFocus: props.autoFocus,
    "aria-describedby": hint ? `${id}-hint` : undefined,
  };
  return (
    <div>
      <label htmlFor={id} className="text-small mb-1.5 block font-semibold">
        {label}
      </label>
      {rows ? (
        <Textarea
          {...shared}
          rows={rows}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          {...shared}
          type={props.type}
          inputMode={props.inputMode}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {hint && (
        <p
          id={`${id}-hint`}
          className="text-muted-foreground text-small mt-1.5 text-pretty"
        >
          {hint}
        </p>
      )}
    </div>
  );
}
