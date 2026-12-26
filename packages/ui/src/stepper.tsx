"use client";

import { Minus, Plus } from "lucide-react";

const BUTTON =
  "bg-background dark:bg-raised relative grid size-8 cursor-pointer place-items-center rounded-full transition-opacity duration-150 after:absolute after:-inset-1.5 hover:opacity-80 disabled:cursor-default disabled:opacity-40 [&_svg]:size-4.25";

/** A number with less and more, for minutes and marks. */
export function Stepper({
  value,
  min,
  max,
  step = 1,
  unit,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  label: string;
  onChange: (value: number) => void;
}) {
  const move = (by: number) =>
    onChange(Math.min(max, Math.max(min, value + by)));
  return (
    <div
      data-slot="stepper"
      role="group"
      aria-label={label}
      className="bg-soft flex h-10.5 shrink-0 items-center gap-1 rounded-full px-1.25"
    >
      <button
        type="button"
        aria-label="Less"
        disabled={value <= min}
        onClick={() => move(-step)}
        className={BUTTON}
      >
        <Minus />
      </button>
      <output className="min-w-16.5 flex-1 text-center font-semibold tabular-nums">
        {value}
        {unit && ` ${unit}`}
      </output>
      <button
        type="button"
        aria-label="More"
        disabled={value >= max}
        onClick={() => move(step)}
        className={BUTTON}
      >
        <Plus />
      </button>
    </div>
  );
}
