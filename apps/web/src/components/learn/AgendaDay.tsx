import { capital, dayParts } from "@/lib/when";
import { cn } from "@tutly/utils";

/** A day on the left with its rows beside it, on a phone above them. */
export function AgendaDay({
  day,
  children,
}: {
  day: Date;
  /** Rows of this day. */
  children: React.ReactNode;
}) {
  const { number, name, detail, isToday } = dayParts(day);
  return (
    <li className="py-2.5 max-md:pt-3.5 max-md:pb-1.5 md:grid md:grid-cols-[8.75rem_minmax(0,1fr)] md:gap-4">
      <h3 className="flex items-baseline gap-2 md:h-17.5 md:items-center md:gap-3">
        <span
          className={cn(
            "shrink-0 text-lg font-semibold tracking-[-0.03em] md:grid md:size-11 md:place-items-center md:rounded-full md:text-[1.375rem]",
            isToday ? "md:bg-primary md:text-primary-foreground" : "md:bg-soft",
          )}
        >
          {number}
        </span>
        <span className="text-lg leading-[1.3] font-semibold tracking-[-0.02em] md:text-[0.90625rem] md:tracking-normal">
          {capital(name)}
          <span className="text-muted-foreground text-small font-normal tracking-normal max-md:ml-2 md:block md:text-[0.8125rem]">
            {detail}
          </span>
        </span>
      </h3>
      <ul>{children}</ul>
    </li>
  );
}
