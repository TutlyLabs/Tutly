import { CalendarDays } from "lucide-react";

import { RowMark } from "@tutly/ui/row";

/** The number of a class in its circle. Do not write it beside it again. */
export const ClassMark = ({
  number,
  className,
}: {
  number: number | null;
  className?: string;
}) => (
  <RowMark className={className}>
    {number === null ? (
      <CalendarDays aria-hidden />
    ) : (
      <span>
        <span className="sr-only">Class </span>
        {number}
      </span>
    )}
  </RowMark>
);
