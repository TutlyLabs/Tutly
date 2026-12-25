import { cn } from "@tutly/utils";

export interface TrendBar {
  key: string;
  /** Read out and shown on hover, such as "Class 21: 255". */
  words: string;
  value: number;
}

/** Bars from old to new. The first and the last carry their number. */
export function Trend({
  bars,
  from,
  to,
}: {
  bars: readonly TrendBar[];
  /** Names below the first and the last bar. */
  from: string;
  to: string;
}) {
  const most = Math.max(1, ...bars.map(({ value }) => value));
  const last = bars.length - 1;
  return (
    <>
      <ol
        data-slot="trend"
        className="border-line mt-6.5 flex h-24 items-end gap-1 border-b"
      >
        {bars.map(({ key, words, value }, index) => (
          <li
            key={key}
            title={words}
            style={{ height: `${(value / most) * 100}%` }}
            className={cn(
              "relative min-h-0.75 max-w-8 flex-1 rounded-t-[4px]",
              index === last ? "bg-foreground" : "bg-foreground/45",
            )}
          >
            <span className="sr-only">{words}</span>
            {(index === 0 || index === last) && (
              <b
                aria-hidden
                className="absolute bottom-[calc(100%+0.25rem)] left-1/2 -translate-x-1/2 text-[0.8125rem] font-semibold"
              >
                {value}
              </b>
            )}
          </li>
        ))}
      </ol>
      <p
        aria-hidden
        className="text-muted-foreground text-micro mt-1.5 flex justify-between"
      >
        <span>{from}</span>
        {last > 0 && <span>{to}</span>}
      </p>
    </>
  );
}
