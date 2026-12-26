import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";

import type { Proof } from "./types";
import { counted } from "./types";

const DAY = 24 * 60 * 60 * 1000;
/** A phone shows the last half of the year. */
const WEEKS_ON_PHONE = 26;

const month = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});

/** Weeks from Monday on, each with its days and how much was done. */
export function weeksOf({ from, days }: NonNullable<Proof["year"]>) {
  const amounts = new Map(days.map(({ day, amount }) => [day, amount]));
  const first = new Date(`${from}T00:00:00Z`);
  const last = first.getTime() + 364 * DAY;
  const monday = first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY;
  const weeks = [];
  for (let start = monday; start <= last; start += 7 * DAY) {
    const dates = Array.from(
      { length: 7 },
      (_, n) => new Date(start + n * DAY),
    );
    const begins = dates.find((date) => date.getUTCDate() === 1);
    weeks.push({
      month: begins ? month.format(begins).slice(0, 3) : null,
      days: dates.map((date) => {
        const isInside = +date >= +first && +date <= last;
        const key = date.toISOString().slice(0, 10);
        return isInside ? (amounts.get(key) ?? 0) : null;
      }),
    });
  }
  return weeks;
}

const SIZES = ["", "size-[38%]", "size-[64%]", "size-full"];

export function Year({ year }: { year: Proof["year"] }) {
  if (!year || year.activeDays === 0) return null;
  const weeks = weeksOf(year);
  const text = `${counted(year.activeDays, "active day")}${
    year.longestRun > 1 ? `. Longest run: ${year.longestRun} days.` : "."
  }`;
  const onPhone = (index: number) =>
    index < weeks.length - WEEKS_ON_PHONE && "max-md:hidden";
  return (
    <Section title="A year of learning">
      <div
        role="img"
        aria-label={text}
        className="flex gap-[2.5px] md:gap-[3px]"
      >
        {weeks.map((week, index) => (
          <div
            key={index}
            className={cn("relative min-w-0 flex-1 pb-6", onPhone(index))}
          >
            <div className="grid gap-[2.5px] md:gap-[3px]">
              {week.days.map((amount, day) => (
                <span
                  key={day}
                  className={cn(
                    "grid aspect-square place-items-center rounded-[22%]",
                    amount !== null && "bg-track",
                  )}
                >
                  {amount ? (
                    <i
                      className={cn(
                        "bg-foreground rounded-[22%]",
                        SIZES[Math.min(amount, 3)],
                      )}
                    />
                  ) : null}
                </span>
              ))}
            </div>
            {week.month && index < weeks.length - 1 && (
              <span className="text-muted-foreground text-micro absolute bottom-0 left-0 whitespace-nowrap">
                {week.month}
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="text-muted-foreground text-small mt-1.5">{text}</p>
    </Section>
  );
}
