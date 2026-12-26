import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { cn } from "@tutly/utils";

import { studentHref } from "../../../tutor/report/_components/hrefs";
import { shownText } from "./book";
import type { BookView } from "./BookTable";
import { Waiting } from "./BookTable";

/** On a phone: one column at a time, never a table that scrolls sideways. */
export function BookList({ courseId, columns, students, averages }: BookView) {
  // The latest exam is what people look for.
  const typed = columns.filter(({ isTyped }) => isTyped);
  const [chosen, setChosen] = useState(typed.at(-1)?.id ?? columns[0]?.id);
  const index = Math.max(
    0,
    columns.findIndex(({ id }) => id === chosen),
  );
  const column = columns[index];
  if (!column) return null;
  const average = averages[index];
  return (
    <>
      <div className="mb-1 flex gap-2">
        <Select value={column.id} onValueChange={setChosen}>
          <SelectTrigger aria-label="Column" className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {columns.map(({ id, name, detail }) => (
              <SelectItem key={id} value={id}>
                <span className="truncate">
                  <span className="font-semibold">{name}</span>
                  {detail && `, ${detail}`}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {column.href && (
          <Button asChild variant="secondary">
            <Link href={column.href}>Open</Link>
          </Button>
        )}
      </div>
      <Rows>
        {students.map((student) => {
          const { id, name, username, image } = student.person;
          const isNumber = typeof column.valueOf(student) === "number";
          return (
            <Row
              key={id}
              className="relative"
              lead={<PersonAvatar accountId={id} src={image} size={38} />}
              title={
                <Link
                  href={studentHref(courseId, username)}
                  className="after:absolute after:inset-0"
                >
                  {name}
                </Link>
              }
              facts={username}
            >
              <span
                className={cn(
                  "text-[1.0625rem] whitespace-nowrap tabular-nums",
                  isNumber && !column.isQuiet
                    ? "font-semibold"
                    : "text-muted-foreground",
                )}
              >
                {column.isWaiting?.(student) && <Waiting className="mr-2" />}
                {shownText(column, student)}
              </span>
              <ChevronRight
                aria-hidden
                className="text-muted-foreground size-4.25 shrink-0"
              />
            </Row>
          );
        })}
      </Rows>
      {typeof average === "number" && (
        <p className="text-muted-foreground border-line flex justify-between border-t py-3.5 text-[0.90625rem]">
          Average
          <span className="pr-7 tabular-nums">
            {average}
            {column.unit}
          </span>
        </p>
      )}
    </>
  );
}
