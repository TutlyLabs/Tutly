"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "@tutly/ui/toast";

import { useHeading } from "@/components/shell/heading";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { onDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Section, SectionAction } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { TabCount } from "@tutly/ui/tab-row";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { classTitle } from "@tutly/utils/titles";

import { AddReports, type SavedReports } from "../reports/AddReports";
import { WithSide } from "../reports/Steps";
import { inWords, plural } from "../reports/types";
import { ClassRows } from "./ClassRows";
import { DropReports } from "./DropReports";
import { hasAttendance, type ClassOverview, type Overview } from "./overview";
import {
  OpenNamesPanel,
  PresentTrend,
  WhichFile,
  YourProgress,
} from "./SidePanels";
import { Students } from "./Students";

const HOME = "/tutor/attendance";
const ALL = "all";
const TABS = ["missing", "done", "students"] as const;
type Tab = (typeof TABS)[number];

interface Adding {
  files: readonly File[];
  classId?: string;
}

export function StaffAttendance({
  overview,
  canAdd,
}: {
  overview: Overview;
  /** Mentors see their own students and add nothing. */
  canAdd: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [adding, setAdding] = useState<Adding | null>(null);
  const [courseId, setCourseId] = useState(params.get("courseId") ?? ALL);

  // The files live only here, so a reload of the second page starts again.
  const isAdding = params.has("add") && adding !== null;
  useHeading("Attendance", isAdding ? HOME : undefined);

  const add = useCallback(
    (files: readonly File[], classId?: string) => {
      setAdding({ files, classId });
      router.push(`${HOME}?add=1`);
    },
    [router],
  );
  const onSaved = ({ classes, present, openNames }: SavedReports) => {
    router.replace(`${HOME}?tab=done`);
    setAdding(null);
    toast.done(`${plural(classes, "class", "classes")} saved`, {
      detail: `${present.toLocaleString("en-IN")} times present.${
        openNames > 0
          ? ` ${plural(openNames, "name is", "names are")} still open.`
          : ""
      }`,
    });
  };

  if (isAdding)
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <AddReports
          files={adding.files}
          classId={adding.classId}
          classes={overview.classes}
          courses={overview.courses}
          onSaved={onSaved}
        />
      </div>
    );

  const courses = overview.courses.filter(
    ({ id }) => courseId === ALL || id === courseId,
  );
  const shown = courses.length > 0 ? courses : overview.courses;
  const classes = overview.classes.filter((item) =>
    shown.some(({ id }) => id === item.courseId),
  );
  const missing = classes.filter((item) => !hasAttendance(item));
  const done = classes.filter(hasAttendance);

  /** A share needs one course: the chosen one, or the one of the last class. */
  const studentsOf = classes[0]?.courseId ?? shown[0]!.id;

  const wanted = params.get("tab");
  const tab: Tab =
    TABS.find((name) => name === wanted) ??
    (canAdd && missing.length > 0 ? "missing" : "done");
  const asked = missing.find(({ id }) => id === params.get("classId"));
  const single = asked ?? (missing.length === 1 ? missing[0] : undefined);

  return (
    <Tabs
      value={tab}
      onValueChange={(name) =>
        router.replace(`${HOME}?tab=${name}`, { scroll: false })
      }
      className="mx-auto max-w-[73.5rem]"
    >
      <PhoneTitle>Attendance</PhoneTitle>
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabsList aria-label="Attendance">
          {canAdd && (
            <TabsTrigger value="missing">
              Missing <TabCount>{missing.length}</TabCount>
            </TabsTrigger>
          )}
          <TabsTrigger value="done">
            {canAdd ? (
              <>
                Done <TabCount>{done.length}</TabCount>
              </>
            ) : (
              "Classes"
            )}
          </TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
        </TabsList>
        {overview.courses.length > 1 && (
          <Select
            value={tab === "students" ? studentsOf : courseId}
            onValueChange={setCourseId}
          >
            <SelectTrigger
              aria-label="Course"
              className="bg-soft dark:bg-soft w-auto max-w-64 rounded-full border-transparent px-4.5 font-semibold"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {tab !== "students" && (
                <SelectItem value={ALL}>
                  {overview.courses.length === 2
                    ? "Both courses"
                    : "All courses"}
                </SelectItem>
              )}
              {overview.courses.map(({ id, title }) => (
                <SelectItem key={id} value={id}>
                  {title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {canAdd && (
        <TabsContent value="missing" className="mt-0">
          <WithSide
            side={
              missing.length > 1 ? (
                <>
                  <YourProgress classes={classes} courses={shown} />
                  <WhichFile />
                </>
              ) : (
                <>
                  <PresentTrend classes={classes} courses={shown} />
                  <WhichFile />
                </>
              )
            }
          >
            {single ? (
              <DropReports
                multiple={false}
                title={classTitle(single.title)}
                onFiles={(files) => add(files, single.id)}
              >
                It was {onDay(single.heldAt)} and has no attendance yet. Add the
                report of the meeting, the rest takes a minute.
              </DropReports>
            ) : missing.length > 0 ? (
              <DropReports
                multiple
                title="Drop all reports at once"
                onFiles={add}
              >
                {inWords(missing.length)} classes have no attendance yet. Tutly
                finds the class of each report by its date and time.
              </DropReports>
            ) : (
              <p className="text-muted-foreground">
                Every class has its attendance.
              </p>
            )}
            {missing.length > 1 && (
              <Section
                title="Missing"
                aside={
                  <span className="text-muted-foreground text-small font-medium">
                    {missing.length} classes
                  </span>
                }
              >
                <ClassRows
                  classes={missing}
                  courses={overview.courses}
                  first={6}
                  onAdd={add}
                />
              </Section>
            )}
            {done.length > 0 && (
              <Section
                title="Done"
                aside={
                  <SectionAction asChild>
                    <Link href={`${HOME}?tab=done`}>All {done.length}</Link>
                  </SectionAction>
                }
              >
                <ClassRows
                  classes={done.slice(0, missing.length > 1 ? 3 : 5)}
                  courses={overview.courses}
                  first={5}
                />
              </Section>
            )}
          </WithSide>
        </TabsContent>
      )}

      <TabsContent value="done" className="mt-0">
        <WithSide
          side={
            <>
              {canAdd && overview.openNames && overview.openNames.names > 0 && (
                <OpenNamesPanel names={overview.openNames} />
              )}
              <PresentTrend classes={classes} courses={shown} />
            </>
          }
        >
          {(canAdd ? done : classes).length > 0 ? (
            <ClassRows
              key={courseId}
              classes={canAdd ? done : classes}
              courses={overview.courses}
              first={10}
            />
          ) : (
            <p className="text-muted-foreground">
              No class has attendance yet.
            </p>
          )}
        </WithSide>
      </TabsContent>

      <TabsContent value="students" className="mt-0">
        <Students key={studentsOf} courseId={studentsOf} />
      </TabsContent>
    </Tabs>
  );
}

export const NoClassYet = ({ canAdd }: { canAdd: boolean }) => (
  <EmptyPage
    thing="calendar"
    title="No class yet"
    className="mx-auto max-w-[73.5rem]"
    action={
      canAdd && (
        <Button asChild>
          <Link href="/courses">Go to your courses</Link>
        </Button>
      )
    }
  >
    {canAdd
      ? "After your first class you add the report of the meeting here. Tutly finds your students in it."
      : "After the first class you see here which of your students were there."}
  </EmptyPage>
);

export const OverviewError = ({ onRetry }: { onRetry: () => void }) => (
  <LoadError onRetry={onRetry} className="mx-auto max-w-[73.5rem]" />
);
