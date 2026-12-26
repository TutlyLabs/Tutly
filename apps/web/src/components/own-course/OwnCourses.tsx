import Link from "next/link";
import { ChevronRight, Link2, Plus } from "lucide-react";

import { YouTubeLogo } from "@/components/player/YouTubeLogo";
import { NEW_COURSE, ownCourseHref } from "@/lib/own-course/hrefs";
import { dateWords, endOfCourse } from "@/lib/own-course/words";
import { useNow } from "@/lib/planner/use-now";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Progress } from "@tutly/ui/progress";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { dayKeyOf } from "@tutly/utils/engagement";

import { CourseLogo } from "./CourseLogo";

type OwnCourseRow = RouterOutputs["ownCourses"]["list"][number];

/** The courses a student has made, below those of the college. */
export function OwnCourses({
  courses,
  className,
}: {
  courses: readonly OwnCourseRow[];
  className?: string;
}) {
  if (courses.length === 0)
    return (
      <Section title="Your own" className={className}>
        <Invite />
      </Section>
    );
  return (
    <Section
      title="Your own"
      className={className}
      aside={
        <Button asChild size="sm" variant="secondary">
          <Link href={NEW_COURSE}>
            <Plus />
            New course
          </Link>
        </Button>
      }
    >
      <Rows>
        {courses.map((course) => (
          <CourseRow key={course.id} course={course} />
        ))}
      </Rows>
    </Section>
  );
}

const Invite = () => (
  <div
    data-slot="panel"
    className="bg-panel rounded-panel flex flex-wrap items-center gap-4 px-5 py-4.5 sm:flex-nowrap"
  >
    <span className="bg-background dark:bg-raised grid size-14 shrink-0 place-items-center rounded-[27%]">
      <YouTubeLogo width={36} />
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-item">Make a course from a playlist</p>
      <p className="text-muted-foreground text-small">
        Paste the link. It gets classes, notes, and the place where you stopped.
      </p>
    </div>
    <Button asChild variant="secondary" className="max-sm:w-full">
      <Link href={NEW_COURSE}>
        <Link2 />
        Paste a link
      </Link>
    </Button>
  </div>
);

function CourseRow({
  course: { id, title, madeBy, total, done, perWeek },
}: {
  course: OwnCourseRow;
}) {
  const today = dayKeyOf(useNow());
  const left = total - done;
  const end =
    left === 0
      ? "All watched"
      : perWeek && `Done on ${dateWords(endOfCourse(left, perWeek, today))}`;
  return (
    <Row
      className="relative max-md:grid max-md:grid-cols-[2.75rem_minmax(0,1fr)] max-md:gap-x-3 max-md:gap-y-2"
      lead={<CourseLogo title={title} size={44} />}
      title={
        <Link
          href={ownCourseHref(id)}
          className="after:absolute after:inset-0 after:rounded-xl max-md:line-clamp-2 max-md:whitespace-normal"
        >
          {title}
        </Link>
      }
      facts={[madeBy, end]}
    >
      <div className="max-md:col-start-2 md:w-52">
        <p className="text-small mb-1.75">
          <b className="font-semibold">{done}</b>
          <span className="text-muted-foreground"> of {total} watched</span>
        </p>
        <Progress value={done} max={total} label={title} />
      </div>
      <ChevronRight
        className="text-muted-foreground size-4.5 shrink-0 max-md:hidden"
        aria-hidden
      />
    </Row>
  );
}
