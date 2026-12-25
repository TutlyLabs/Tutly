"use client";

import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  FileText,
  Search,
} from "lucide-react";

import { dayName, timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { Facts, Panel } from "@tutly/ui/panel";
import { RowMark } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { classTitle } from "@tutly/utils/titles";

import { ClassPicker } from "./ClassPicker";
import { StepHead, Steps, WithSide } from "./Steps";
import { inWords, plural, type StaffClass, type StaffCourse } from "./types";
import type { Choice, FilePlace, ReportFile } from "./upload";

const FIRST_ROWS = 5;

export interface PlacedFile {
  file: ReportFile;
  place: FilePlace;
  /** It could not be placed without staff, so it stays in the grey part. */
  asked: boolean;
}

interface ClassesStepProps {
  files: readonly PlacedFile[];
  classes: readonly StaffClass[];
  courses: readonly StaffCourse[];
  onChoose: (fileId: string, choice: Choice | undefined) => void;
  onNext: () => void;
}

const peopleIn = ({ report }: ReportFile) =>
  new Set(report?.lines.map(({ name }) => name.toLowerCase())).size;

function FileCell({ file }: { file: ReportFile }) {
  const start = file.report?.start;
  return (
    <div className="flex min-w-0 items-center gap-3 max-md:col-span-full">
      <FileText className="text-muted-foreground size-5 shrink-0" />
      <div className="min-w-0 leading-[1.35]">
        <p className="truncate text-[0.9375rem] font-[550]">{file.name}</p>
        <Parts className="text-muted-foreground text-[0.84375rem]">
          {start ? `${dayName(start)}, ${timeOfDay(start)}` : "No times inside"}
          {file.report && plural(peopleIn(file), "person", "people")}
        </Parts>
      </div>
    </div>
  );
}

const Arrow = () => (
  <ArrowRight
    aria-hidden
    className="text-muted-foreground size-4.5 max-md:hidden"
  />
);

export function ClassesStep({
  files,
  classes,
  courses,
  onChoose,
  onNext,
}: ClassesStepProps) {
  const [showsAll, setShowsAll] = useState(false);
  const classOf = (id: string) => classes.find((item) => item.id === id);
  const courseTitle = (id: string | undefined) =>
    courses.find((course) => course.id === id)?.title ?? "";

  const asked = files.filter((it) => it.asked);
  const fit = files.filter((it) => !it.asked);
  const placed = files.filter(({ place }) => place.is === "PLACED");
  const waiting = files.filter(
    ({ place }) => place.is !== "PLACED" && place.is !== "LEFT_OUT",
  );
  const starts = files
    .flatMap(({ file }) => (file.report?.start ? [file.report.start] : []))
    .sort((a, b) => a.getTime() - b.getTime());
  const [first, last] = [starts[0], starts.at(-1)];
  const range =
    first && last
      ? dayName(first) === dayName(last)
        ? dayName(first)
        : `${dayName(first)} to ${dayName(last)}`
      : null;
  const perCourse = courses.flatMap(({ id, title }) => {
    const count = placed.filter(
      ({ place }) =>
        place.is === "PLACED" && classOf(place.classId)?.courseId === id,
    ).length;
    return count > 0 ? [{ name: title, value: count }] : [];
  });

  const className = (id: string) => (
    <>
      <RowMark className="size-11">
        {classOf(id)?.number ?? <CalendarDays />}
      </RowMark>
      <span className="min-w-0 text-left">
        <span className="text-item line-clamp-2">
          {classTitle(classOf(id)?.title ?? "")}
        </span>
        <span className="text-muted-foreground text-small block">
          {courseTitle(classOf(id)?.courseId)}
        </span>
      </span>
    </>
  );
  const picker = (fileId: string, trigger: React.ReactNode) => (
    <ClassPicker
      classes={classes}
      courses={courses}
      onPick={(classId) => onChoose(fileId, { classId })}
    >
      {trigger}
    </ClassPicker>
  );
  const leaveOut = (fileId: string) => (
    <SectionAction onClick={() => onChoose(fileId, { leftOut: true })}>
      Leave out
    </SectionAction>
  );

  const question = ({ file, place }: PlacedFile) => {
    const undo = (
      <SectionAction onClick={() => onChoose(file.id, undefined)}>
        Undo
      </SectionAction>
    );
    if (place.is === "LEFT_OUT")
      return (
        <p className="text-small flex items-center gap-4 font-[550]">
          Left out {undo}
        </p>
      );
    if (place.is === "PLACED")
      return (
        <p className="flex items-center gap-3">
          {className(place.classId)}
          <span className="ml-auto flex items-center gap-4">
            {undo}
            <Check aria-label="Placed" className="text-success size-4.5" />
          </span>
        </p>
      );
    if (place.is === "NO_REPORT")
      return (
        <>
          <p className="text-small font-[550]">Not a report of a meeting</p>
          <p className="mt-2">{leaveOut(file.id)}</p>
        </>
      );
    if (place.is === "SECOND") {
      const { classId } = place;
      return (
        <>
          <p className="text-small font-[550]">
            {classTitle(classOf(classId)?.title ?? "This class")} has attendance
            already
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button
              variant="secondary"
              onClick={() => onChoose(file.id, { classId, mode: "REPLACE" })}
            >
              Replace it
            </Button>
            <Button
              variant="secondary"
              onClick={() => onChoose(file.id, { classId, mode: "ADD" })}
            >
              Add to it
            </Button>
            {leaveOut(file.id)}
          </p>
        </>
      );
    }
    return (
      <>
        <p className="text-small font-[550]">
          {place.options.length > 1
            ? `${inWords(place.options.length)} classes on that day`
            : place.options.length === 1
              ? "One class on that day, at another time"
              : file.report?.start
                ? "No class on that day"
                : "No times inside, so you choose the class"}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          {place.options.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onChoose(file.id, { classId: id })}
              className="bg-track flex h-12 max-w-full cursor-pointer items-center gap-2.5 rounded-full pr-4 pl-1.75 text-left leading-[1.2] transition-colors duration-150 hover:bg-(--quiet-hover)"
            >
              <RowMark className="bg-background text-small size-8.5">
                {classOf(id)?.number ?? <CalendarDays />}
              </RowMark>
              <span className="min-w-0">
                <span className="block truncate text-[0.90625rem] font-[550]">
                  {classTitle(classOf(id)?.title ?? "")}
                </span>
                <span className="text-muted-foreground block truncate text-[0.8125rem]">
                  {courseTitle(classOf(id)?.courseId)}
                </span>
              </span>
            </button>
          ))}
          {place.options.length === 0 &&
            picker(
              file.id,
              <Button variant="secondary">
                <Search />
                Choose a class
              </Button>,
            )}
          {leaveOut(file.id)}
        </div>
      </>
    );
  };

  const isAll = placed.length === files.length;
  return (
    <>
      <Steps now={0} />
      <WithSide
        side={
          <Panel title={plural(files.length, "report")}>
            <Facts
              items={[
                ...(range ? [{ name: "From", value: range }] : []),
                ...perCourse,
                ...(waiting.length > 0
                  ? [{ name: "Need you", value: waiting.length }]
                  : []),
              ]}
            />
            <Button
              className="mt-3.5 w-full"
              disabled={placed.length === 0}
              onClick={onNext}
            >
              Next: names
            </Button>
            {waiting.length > 0 && placed.length > 0 && (
              <p className="text-muted-foreground mt-3 text-center text-[0.84375rem] leading-normal">
                Reports you leave open are not saved. The other {placed.length}{" "}
                go on.
              </p>
            )}
          </Panel>
        }
      >
        <StepHead title="Which class?">
          <p className="text-muted-foreground mt-1">
            {files.length === 1
              ? isAll
                ? "The report has found its class."
                : "This report needs you."
              : `${isAll ? "All" : `${placed.length} of`} ${files.length} reports ${placed.length === 1 ? "has found its" : "have found their"} class by the date and time inside the file.`}
            {files.length > 1 &&
              waiting.length > 0 &&
              ` ${inWords(waiting.length)} ${waiting.length === 1 ? "needs" : "need"} you.`}
          </p>
        </StepHead>

        {asked.length > 0 && (
          <ul
            data-slot="panel"
            className="bg-panel rounded-panel divide-line divide-y px-3.5 md:px-5 md:py-1"
          >
            {asked.map((it) => (
              <li
                key={it.file.id}
                className="grid gap-x-4 gap-y-2 py-4 md:grid-cols-[minmax(0,14.375rem)_1.125rem_minmax(0,1fr)]"
              >
                <FileCell file={it.file} />
                <span className="mt-3 max-md:hidden">
                  <Arrow />
                </span>
                <div className="min-w-0 max-md:pl-8">{question(it)}</div>
              </li>
            ))}
          </ul>
        )}

        {fit.length > 0 && (
          <Section
            title="These fit"
            aside={
              <span className="text-muted-foreground text-small font-medium">
                {fit.length}
              </span>
            }
          >
            <ul className="divide-line divide-y">
              {(showsAll ? fit : fit.slice(0, FIRST_ROWS)).map(
                ({ file, place }) => (
                  <li
                    key={file.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3.25 md:grid-cols-[minmax(0,18rem)_1.125rem_minmax(0,1fr)_auto]"
                  >
                    <FileCell file={file} />
                    <Arrow />
                    {place.is === "PLACED" &&
                      picker(
                        file.id,
                        <button
                          type="button"
                          title="Choose another class"
                          className="group flex min-w-0 cursor-pointer items-center gap-3 rounded-lg max-md:pl-8 [&_.text-item]:underline-offset-4 [&:hover_.text-item]:underline"
                        >
                          {className(place.classId)}
                        </button>,
                      )}
                    <Check
                      aria-label="Placed"
                      className="text-success mx-2 size-4.5"
                    />
                  </li>
                ),
              )}
            </ul>
            {!showsAll && fit.length > FIRST_ROWS && (
              <Button
                variant="secondary"
                className="mt-3.5 w-full"
                onClick={() => setShowsAll(true)}
              >
                Show all {fit.length}
              </Button>
            )}
          </Section>
        )}
      </WithSide>
    </>
  );
}
