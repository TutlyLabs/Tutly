import Link from "next/link";
import { CalendarDays, Play } from "lucide-react";

import { dayName, dueWords, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { Parts } from "@tutly/ui/parts";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

export type Outline = RouterOutputs["studentCourse"]["outline"];
export type OutlineClass = Outline["classes" | "coming"][number];
export type OutlineWork = OutlineClass["work"][number];

export const classHref = (courseId: string, classId: string) =>
  `/courses/class?id=${courseId}&classId=${classId}`;

/** Counts the classes held so far, like the head of the course page. */
export const allClassesWords = ({ classes }: Outline) =>
  classes.length > 1 ? `All ${classes.length} classes` : "All classes";

export const markWords = (score: number, maxScore: number | null) =>
  maxScore
    ? `${score} of ${maxScore}`
    : `${score} ${score === 1 ? "point" : "points"}`;

/** Where an assignment stands, in a few words. */
export function workWords({ status, dueDate }: OutlineWork) {
  if (status.kind === "waiting") return "With your mentor";
  if (status.kind === "marked") return markWords(status.score, status.maxScore);
  if (dueDate) {
    const { day } = dueWords(dueDate);
    return day.startsWith("Was") ? day : `Due ${day.toLowerCase()}`;
  }
  return status.started ? "Started" : "Not handed in";
}

export function classWords({
  recorded,
  live,
  date,
}: Pick<OutlineClass, "recorded" | "live" | "date">) {
  if (live) return "Live now";
  const day = dayName(date);
  if (date > new Date()) {
    return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${timeOfDay(date)}`;
  }
  return `${recorded ? "Recorded" : "Live"} ${day}`;
}

export function ClassRow({
  courseId,
  item,
  next,
}: {
  courseId: string;
  item: OutlineClass;
  /** The one to open now. */
  next?: boolean;
}) {
  const { attended, number } = item;
  return (
    <li>
      <Link
        href={classHref(courseId, item.id)}
        className="group flex min-w-0 flex-wrap items-center gap-x-3 rounded-lg py-3.25 md:flex-nowrap md:gap-3.5"
      >
        <RowMark
          className={cn(
            "max-md:self-start",
            next && "bg-primary text-primary-foreground [&_svg]:size-4",
          )}
        >
          {next ? (
            <Play className="ml-0.5 fill-current" />
          ) : (
            (number ?? <CalendarDays />)
          )}
        </RowMark>
        <span className="min-w-0 flex-1">
          <span className="text-item line-clamp-2 underline-offset-4 group-hover:underline">
            {classTitle(item.title)}
          </span>
          <Parts className="text-muted-foreground text-small">
            {next &&
              number &&
              numberInTitle(item.title) === null &&
              `Class ${number}`}
            {classWords(item)}
            {attended &&
              (attended.minutes
                ? `You stayed ${attended.minutes} min`
                : "You were there")}
            {attended === false && "Missed"}
          </Parts>
        </span>
        {item.work.map((work) => (
          <span
            key={work.id}
            className="text-muted-foreground min-w-0 text-[0.84375rem] leading-[1.35] max-md:w-full max-md:pt-1 max-md:pl-13 md:w-[38%] md:text-right"
          >
            <span className="text-foreground font-[550] max-md:mr-2 md:line-clamp-2 md:text-[0.90625rem] md:text-balance">
              {work.title}
            </span>
            <span className="whitespace-nowrap md:block">
              {workWords(work)}
            </span>
          </span>
        ))}
      </Link>
    </li>
  );
}
