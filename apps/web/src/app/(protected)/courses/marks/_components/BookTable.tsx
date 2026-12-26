import Link from "next/link";
import { Clock3 } from "lucide-react";

import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import { studentHref } from "../../../tutor/report/_components/hrefs";
import type { BookStudent, Shown } from "./book";
import { shownText } from "./book";

export interface BookView {
  courseId: string;
  columns: readonly Shown[];
  students: readonly BookStudent[];
  /** "62 students" */
  title: string;
  /** One for each column. */
  averages: readonly (number | null)[];
}

const cell = "border-line border-b px-3 text-right whitespace-nowrap";
/** Stays in place while the marks scroll behind it. */
const first = "bg-background border-line sticky left-0 z-1 border-b text-left";

/** A row for each student, a column for each mark. */
export function BookTable({
  courseId,
  columns,
  students,
  title,
  averages,
}: BookView) {
  return (
    <div
      className="focus-visible:outline-ring overflow-x-auto rounded-lg focus-visible:outline-2"
      role="region"
      aria-label="Marks"
      tabIndex={0}
    >
      <table className="w-full border-separate border-spacing-0 tabular-nums">
        <thead>
          <tr className="align-bottom">
            <th
              scope="col"
              className={cn(
                first,
                "text-muted-foreground text-small pr-3 pb-2.5 font-normal",
              )}
            >
              {title}
            </th>
            {columns.map(({ id, name, detail, href, isQuiet }) => (
              <th
                key={id}
                scope="col"
                className={cn(cell, "pb-2.5 text-[0.90625rem]")}
              >
                <span
                  className={cn(
                    "block max-w-36 truncate font-[550]",
                    isQuiet && "text-muted-foreground font-normal",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      className="underline-offset-4 hover:underline"
                    >
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </span>
                <span className="text-muted-foreground text-small block font-normal">
                  {detail ?? <>&nbsp;</>}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {students.map((student) => {
            const { id, name, username, image } = student.person;
            return (
              <tr key={id}>
                <th scope="row" className={cn(first, "py-2.5 pr-3")}>
                  <Link
                    href={studentHref(courseId, username)}
                    className="group flex max-w-72 items-center gap-3.5"
                  >
                    <PersonAvatar accountId={id} src={image} size={36} />
                    <span className="min-w-0">
                      <span className="text-item block truncate underline-offset-4 group-hover:underline">
                        {name}
                      </span>
                      <span className="text-muted-foreground text-small block truncate font-normal">
                        {username}
                      </span>
                    </span>
                  </Link>
                </th>
                {columns.map((column) => (
                  <Mark key={column.id} column={column} student={student} />
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="text-muted-foreground text-[0.90625rem]">
            <th
              scope="row"
              className="bg-background sticky left-0 py-3.5 pr-3 text-left font-normal"
            >
              Average
            </th>
            {columns.map(({ id, unit }, index) => (
              <td key={id} className="px-3 text-right whitespace-nowrap">
                {averages[index] ?? "–"}
                {averages[index] !== null && unit}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Mark({ column, student }: { column: Shown; student: BookStudent }) {
  const isNumber = typeof column.valueOf(student) === "number";
  return (
    <td
      className={cn(
        cell,
        "text-[0.9375rem]",
        isNumber && !column.isQuiet ? "font-[550]" : "text-muted-foreground",
      )}
    >
      {column.isWaiting?.(student) && <Waiting className="mr-2" />}
      {shownText(column, student)}
    </td>
  );
}

/** Work of this student waits for a mark. */
export const Waiting = ({ className }: { className?: string }) => (
  <Clock3
    role="img"
    aria-hidden={false}
    className={cn(
      "text-muted-foreground inline size-4 align-[-0.1875rem]",
      className,
    )}
  >
    <title>Work to mark</title>
  </Clock3>
);
