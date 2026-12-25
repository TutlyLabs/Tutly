import Link from "next/link";

import { Trend } from "@tutly/ui/trend";
import { Button } from "@tutly/ui/button";
import { Facts, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { classTitle } from "@tutly/utils/titles";

import { plural, type StaffCourse } from "../reports/types";
import {
  hasAttendance,
  trendOf,
  type ClassOverview,
  type Overview,
} from "./overview";

export function WhereYouStand({
  classes,
  courses,
}: {
  classes: readonly ClassOverview[];
  courses: readonly StaffCourse[];
}) {
  const done = classes.filter(hasAttendance).length;
  const missing = courses.flatMap(({ id, title }) => {
    const count = classes.filter(
      (item) => item.courseId === id && !hasAttendance(item),
    ).length;
    return count > 0 ? [{ name: title, value: `${count} missing` }] : [];
  });
  return (
    <Panel title="Where you stand">
      <Progress
        value={done}
        max={classes.length}
        label="Classes with attendance"
        className="mt-3"
      />
      <p className="text-muted-foreground mt-2">
        {done} of {plural(classes.length, "class has", "classes have")}{" "}
        attendance
      </p>
      {courses.length > 1 && missing.length > 0 && (
        <div className="border-line mt-3 border-t pt-2">
          <Facts items={missing} />
        </div>
      )}
    </Panel>
  );
}

export function OpenNamesPanel({
  names: { names, classes, first },
}: {
  names: NonNullable<Overview["openNames"]>;
}) {
  const quoted = first.map((name) => `“${name}”`);
  const more = names - first.length;
  return (
    <Panel title={plural(names, "open name")} className="mb-4">
      <p className="text-muted-foreground">
        {more > 0
          ? `${quoted.join(", ")} and ${more} more`
          : quoted.join(" and ")}
        , in {plural(classes, "class", "classes")}. Their time counts as soon as
        you place them.
      </p>
      <Button asChild variant="secondary" className="mt-3.5 w-full">
        <Link href="/tutor/attendance/names">Place them</Link>
      </Button>
    </Panel>
  );
}

export const WhichFile = () => (
  <Panel title="Which file?" className="mt-4">
    <p className="text-muted-foreground">
      In your meeting tool: Reports, then Participants, then Export. One file
      per class, .csv or .xlsx.
    </p>
  </Panel>
);

export function PresentTrend({
  classes,
  courses,
  className,
}: {
  classes: readonly ClassOverview[];
  courses: readonly StaffCourse[];
  className?: string;
}) {
  const last = trendOf(classes);
  const [first, newest] = [last[0], last.at(-1)];
  if (!first || !newest || last.length < 2) return null;
  const isMixed = new Set(classes.map(({ courseId }) => courseId)).size > 1;
  const course = courses.find(({ id }) => id === newest.courseId);
  return (
    <Panel title={`Present, last ${last.length} classes`} className={className}>
      {isMixed && course && (
        <p className="text-muted-foreground text-small -mt-1.5">
          {course.title}
        </p>
      )}
      <Trend
        bars={last.map((item) => ({
          key: item.id,
          words: `${classTitle(item.title)}: ${item.present}`,
          value: item.present,
        }))}
        from={first.number ? `Class ${first.number}` : "First"}
        to={newest.number ? String(newest.number) : "Newest"}
      />
    </Panel>
  );
}
