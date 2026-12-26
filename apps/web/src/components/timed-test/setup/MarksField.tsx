"use client";

import { useState } from "react";

import { Input } from "@tutly/ui/input";
import { formatMark, PAPER_LIMITS } from "@tutly/utils/papers";

/** "1.5" or "1,5" in hundredths, `null` for anything else. */
export function readMarksField(text: string): number | null {
  const given = text.trim().replace(",", ".");
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(given)) return null;
  const points = Math.round(Number(given) * 100);
  return points <= PAPER_LIMITS.points ? points : null;
}

/** Marks in hundredths, written as people do: "0.5". */
export function MarksField({
  value,
  onChange,
  ...props
}: Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "type" | "inputMode"
> & {
  /** `null` for an empty field. */
  value: number | null;
  onChange: (points: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? "" : formatMark(value));
  const isWrong = text.trim() !== "" && readMarksField(text) === null;
  return (
    <Input
      {...props}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      aria-invalid={isWrong || undefined}
      onChange={(event) => {
        setText(event.currentTarget.value);
        onChange(readMarksField(event.currentTarget.value));
      }}
    />
  );
}
