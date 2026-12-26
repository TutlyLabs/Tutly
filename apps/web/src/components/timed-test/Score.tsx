import { Progress } from "@tutly/ui/progress";
import { formatMark } from "@tutly/utils/papers";

/** The marks of one student, and of each part when there are several. */
export function Score({
  total,
  max,
  parts,
}: {
  /** All in hundredths. */
  total: number;
  max: number;
  parts: { title: string | null; points: number; max: number }[];
}) {
  return (
    <section
      aria-label="Marks"
      className="grid items-center gap-x-6 gap-y-3 pt-1 pb-2 md:grid-cols-[11.875rem_minmax(0,1fr)]"
    >
      <p className="text-muted-foreground flex items-baseline gap-2 text-base">
        <b className="text-foreground text-[1.625rem] leading-tight font-[650] tracking-[-0.035em]">
          {formatMark(total)}
        </b>
        of {formatMark(max)} marks
      </p>
      {parts.length > 1 && (
        <ul>
          {parts.map((part, index) => {
            const name = part.title ?? `Part ${index + 1}`;
            return (
              <li
                key={index}
                className="grid grid-cols-[7.75rem_minmax(0,1fr)_4.75rem] items-center gap-3.5 py-1.25 text-[0.90625rem] md:grid-cols-[8.75rem_minmax(0,1fr)_5.375rem]"
              >
                <span className="truncate" title={name}>
                  {name}
                </span>
                <Progress value={part.points} max={part.max} label={name} />
                <b className="text-right font-semibold">
                  {formatMark(part.points)} of {formatMark(part.max)}
                </b>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
