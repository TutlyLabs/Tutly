"use client";

import { Stepper } from "@tutly/ui/stepper";
import { cn } from "@tutly/utils";

import { PRESENT_FROM } from "./types";
import type { Stays as StayBars } from "./upload";

const LABELS = 4;

/** How many people stayed how long. From the line on they count as present. */
export function Stays({
  stays: { step, bars },
  presentFrom,
  together,
  onChange,
}: {
  stays: StayBars;
  presentFrom: number;
  /** Several reports in one picture. */
  together: boolean;
  onChange: (minutes: number) => void;
}) {
  const most = Math.max(1, ...bars);
  const everyBars = Math.ceil(bars.length / LABELS);
  return (
    <section className="mt-9">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-section">Present from</h2>
          <p className="text-muted-foreground text-small">
            Minutes in the class{together && ", all reports together"}
          </p>
        </div>
        <Stepper
          label="Present from"
          unit="min"
          value={presentFrom}
          min={PRESENT_FROM.min}
          max={PRESENT_FROM.max}
          step={PRESENT_FROM.step}
          onChange={onChange}
        />
      </div>
      <ol
        aria-label="How long people stayed"
        className="border-line mt-4.5 flex h-23 items-end gap-1 border-b"
      >
        {bars.map((count, index) => {
          const from = index * step;
          const words =
            index === bars.length - 1
              ? `${from} minutes and more: ${count}`
              : `${from} to ${from + step} minutes: ${count}`;
          return (
            <li
              key={from}
              title={words}
              style={{ height: `${(count / most) * 100}%` }}
              className={cn(
                "min-h-0.75 flex-1 rounded-t-[4px] transition-colors duration-150",
                from >= presentFrom ? "bg-foreground" : "bg-foreground/30",
              )}
            >
              <span className="sr-only">{words}</span>
            </li>
          );
        })}
      </ol>
      <p
        aria-hidden
        className="text-muted-foreground text-micro relative mt-1.5 h-5"
      >
        {bars.map(
          (_, index) =>
            index % everyBars === 0 && (
              <span
                key={index}
                className="absolute"
                style={{ left: `${(index / bars.length) * 100}%` }}
              >
                {index * step}
              </span>
            ),
        )}
      </p>
    </section>
  );
}
