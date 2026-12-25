import { cn } from "@tutly/utils";

import type { Tone } from "./tone";
import { Skeleton } from "./skeleton";
import { toneSoft } from "./tone";

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const month = new Intl.DateTimeFormat(undefined, { month: "short" });

export function DayTile({
  date,
  tone = "neutral",
  caption = "weekday",
  className,
}: {
  date: Date | null;
  tone?: Tone;
  caption?: "weekday" | "month";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-11 shrink-0 flex-col items-center justify-center rounded-xl",
        toneSoft[tone],
        tone === "neutral" && "text-foreground",
        className,
      )}
      aria-hidden
    >
      {date ? (
        <>
          <span className="text-[11px] leading-3 font-medium opacity-80">
            {(caption === "month" ? month : weekday).format(date)}
          </span>
          <span className="text-[17px] leading-5 font-semibold tracking-tight">
            {date.getDate()}
          </span>
        </>
      ) : (
        <span className="h-0.5 w-3.5 rounded-full bg-current opacity-40" />
      )}
    </span>
  );
}

export function DayTileSkeleton() {
  return <Skeleton className="size-11 shrink-0 rounded-xl" />;
}
