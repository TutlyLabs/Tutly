import { cn } from "@tutly/utils";

const TONES = {
  present: "bg-foreground",
  early: "bg-foreground/45",
  away: "bg-track",
};

/** How many were there, left early and were not there, in one line. */
export function Split({
  present,
  early,
  away,
}: {
  present: number;
  early: number;
  away: number;
}) {
  const parts = [
    { tone: "present", label: "Present", count: present },
    { tone: "early", label: "Left early", count: early },
    { tone: "away", label: "Not there", count: away },
  ] as const;
  return (
    <section aria-label="Attendance of this class">
      <div aria-hidden className="flex h-3 gap-0.5">
        {parts.map(
          ({ tone, count }) =>
            count > 0 && (
              <span
                key={tone}
                className={cn("min-w-1 rounded-[4px]", TONES[tone])}
                style={{ flex: count }}
              />
            ),
        )}
      </div>
      <dl className="mt-3.5 flex gap-5 md:gap-10">
        {parts.map(({ tone, label, count }) => (
          <div
            key={tone}
            className="relative flex flex-col-reverse pl-4.25 md:pl-5"
          >
            <span
              aria-hidden
              className={cn(
                "absolute top-2.5 left-0 size-2.75 rounded-[3px]",
                TONES[tone],
              )}
            />
            <dt className="text-muted-foreground md:text-small text-[0.8125rem]">
              {label}
            </dt>
            <dd className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:text-[1.625rem]">
              {count}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
