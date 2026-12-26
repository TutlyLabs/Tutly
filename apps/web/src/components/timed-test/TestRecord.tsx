import type { ReactNode } from "react";
import { Eye } from "lucide-react";

import type { LogEntry } from "@tutly/utils/papers";
import { timeOfDay } from "@/lib/when";
import { Rows } from "@tutly/ui/row";
import { readRecord } from "@tutly/utils/papers";

/** Who sees something, in one quiet line. */
export const WhoSees = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-small mt-4.5 flex items-start gap-2 leading-[1.45]">
    <Eye className="mt-0.5 size-3.75 shrink-0" aria-hidden />
    {children}
  </p>
);

/** The same words for the student and for staff. */
export function TestRecord({ entries }: { entries: readonly LogEntry[] }) {
  return (
    <Rows>
      {readRecord(entries).map(({ at, text }, index) => (
        <li
          key={index}
          className="py-3 md:grid md:grid-cols-[7.5rem_minmax(0,1fr)] md:items-baseline md:gap-2.5"
        >
          <time
            dateTime={at.toISOString()}
            className="text-muted-foreground text-small block"
          >
            {timeOfDay(at)}
          </time>
          {text}
        </li>
      ))}
    </Rows>
  );
}
