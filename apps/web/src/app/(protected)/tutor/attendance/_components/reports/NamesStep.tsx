"use client";

import { useMemo, useState } from "react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { classTitle } from "@tutly/utils/titles";

import { minutesWords, NameRow } from "./NameRow";
import { Stays } from "./Stays";
import { StepHead, Steps, WithSide } from "./Steps";
import { plural, type StaffClass, type StaffCourse } from "./types";
import {
  staysOf,
  totalsOf,
  unknownNames,
  withAnswers,
  type Answers,
  type ClassReport,
  type CourseContext,
  type UnknownName,
} from "./upload";

const FIRST_ROWS = 8;

export interface SaveState {
  /** Classes that are done, while saving. */
  saved: number;
  isSaving: boolean;
  /** Class id and the reason, for what could not be saved. */
  failed: ReadonlyMap<string, string>;
}

interface NamesStepProps {
  /** As they were matched, without the answers. */
  reports: readonly ClassReport[];
  contexts: ReadonlyMap<string, CourseContext>;
  classes: readonly StaffClass[];
  courses: readonly StaffCourse[];
  answers: Answers;
  onAnswer: (key: string, username: string | null | undefined) => void;
  presentFrom: number;
  onPresentFrom: (minutes: number) => void;
  /** Only one file was chosen, so the page is about one class. */
  single: boolean;
  save: SaveState;
  onSave: () => void;
}

export function NamesStep({
  reports,
  contexts,
  classes,
  courses,
  answers,
  onAnswer,
  presentFrom,
  onPresentFrom,
  single,
  save,
  onSave,
}: NamesStepProps) {
  const [showsAll, setShowsAll] = useState(false);
  const names = useMemo(() => unknownNames(reports), [reports]);
  const answered = useMemo(
    () => reports.map((report) => withAnswers(report, answers)),
    [reports, answers],
  );
  const stays = useMemo(() => staysOf(answered), [answered]);
  const totals = useMemo(
    () => totalsOf(answered, presentFrom),
    [answered, presentFrom],
  );
  const placed = useMemo(
    () =>
      new Set(
        answered.flatMap((report) =>
          report.placed.map(({ username }) => username),
        ),
      ).size,
    [answered],
  );
  const staff = useMemo(
    () => [...new Set(reports.flatMap((report) => report.staff))],
    [reports],
  );

  const classOf = (id: string) => classes.find((item) => item.id === id);
  const studentsIn = (classId: string) =>
    courses.find(({ id }) => id === classOf(classId)?.courseId)?.students ?? 0;
  /** Of all courses in which the name came up. */
  const studentsOf = (courseIds: readonly string[]) => {
    const people = courseIds.flatMap((id) => contexts.get(id)?.people ?? []);
    return [
      ...new Map(
        people
          .filter(({ isStaff }) => !isStaff)
          .map((person) => [person.username, person]),
      ).values(),
    ];
  };

  const open = names.filter(({ key }) => !answers.has(key)).length;
  const sure = names.filter(
    ({ key, suggestion }) =>
      suggestion?.because === "SAME_NAME" && !answers.has(key),
  );
  const count = reports.length;

  const row = ({
    key,
    name,
    classIds,
    courseIds,
    suggestion,
    shortest,
    longest,
  }: UnknownName) => {
    const minutes = minutesWords(shortest, longest);
    return (
      <NameRow
        key={key}
        name={name}
        where={
          single
            ? minutes
            : classIds.length === 1
              ? `in ${classTitle(classOf(classIds[0]!)?.title ?? "")}`
              : `in ${classIds.length} reports`
        }
        hint={single ? undefined : minutes}
        students={studentsOf(courseIds)}
        suggestion={suggestion}
        answer={answers.get(key)}
        onAnswer={(username) => onAnswer(key, username)}
      />
    );
  };

  const [only] = totals;
  const lowest = [...totals].sort((a, b) => a.present - b.present)[0];
  const average = Math.round(
    totals.reduce((sum, { present }) => sum + present, 0) / Math.max(1, count),
  );
  const sameSize =
    new Set(reports.map(({ classId }) => studentsIn(classId))).size === 1;
  const facts =
    count === 1 && only
      ? [
          { name: "Present", value: only.present },
          { name: "Left early", value: only.early },
          {
            name: "Not there",
            value: Math.max(
              0,
              studentsIn(only.classId) - only.present - only.early,
            ),
          },
        ]
      : [
          {
            name: "Present, on average",
            value:
              sameSize && lowest ? (
                <OutOf value={average} of={studentsIn(lowest.classId)} />
              ) : (
                average
              ),
          },
          ...(lowest
            ? [
                {
                  name: "Lowest",
                  value: `${classTitle(classOf(lowest.classId)?.title ?? "")}, ${lowest.present}`,
                },
              ]
            : []),
          { name: "Open names", value: open },
        ];

  return (
    <>
      <Steps now={1} />
      <WithSide
        side={
          <Panel
            title={
              count === 1 && only
                ? classTitle(classOf(only.classId)?.title ?? "")
                : plural(count, "class", "classes")
            }
          >
            <Facts items={facts} />
            {save.failed.size > 0 && (
              <div role="alert" className="text-small mt-2">
                <p className="text-danger font-medium">
                  {plural(save.failed.size, "class", "classes")} could not be
                  saved
                </p>
                <ul className="text-muted-foreground mt-1 list-disc pl-4">
                  {[...save.failed].slice(0, 4).map(([classId, reason]) => (
                    <li key={classId}>
                      {classTitle(classOf(classId)?.title ?? "")}: {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Button
              className="mt-3.5 w-full"
              disabled={save.isSaving}
              onClick={onSave}
            >
              {save.isSaving
                ? count === 1
                  ? "Saving…"
                  : `Saving ${save.saved} of ${count}…`
                : save.failed.size > 0
                  ? "Try again"
                  : count === 1
                    ? "Save attendance"
                    : `Save ${count} classes`}
            </Button>
            {open > 0 && (
              <p className="text-muted-foreground mt-3 text-center text-[0.84375rem] leading-normal">
                Open names do not stop you. They stay here until you place them.
              </p>
            )}
          </Panel>
        }
      >
        {names.length > 0 ? (
          <StepHead title="Who is this?">
            <p className="text-muted-foreground mt-1">
              {count > 1 &&
                `Settled once, it counts in ${count === 2 ? "both" : `all ${count}`} reports. `}
              {plural(placed, "person is", "people are")} placed,{" "}
              {open > 0
                ? `${plural(open, "name is", "names are")} open.`
                : "every name is settled."}
            </p>
            {sure.length > 1 && (
              <Button
                variant="secondary"
                className="mt-3.5"
                onClick={() => {
                  for (const { key, suggestion } of sure)
                    onAnswer(key, suggestion!.username);
                }}
              >
                Yes to {sure.length} with the same name
              </Button>
            )}
          </StepHead>
        ) : (
          <StepHead title="Names">
            <p className="text-muted-foreground mt-1">
              Everybody is placed: {plural(placed, "person", "people")}, by
              email address or roll number. Nothing is saved yet.
            </p>
          </StepHead>
        )}
        <ul className="divide-line divide-y">
          {(showsAll ? names : names.slice(0, FIRST_ROWS)).map(row)}
        </ul>
        {!showsAll && names.length > FIRST_ROWS && (
          <Button
            variant="secondary"
            className="mt-3.5 w-full"
            onClick={() => setShowsAll(true)}
          >
            Show all {names.length}
          </Button>
        )}
        {staff.length > 0 && (
          <p className="text-muted-foreground text-small mt-3">
            Not students, so left out: {staff.slice(0, 5).join(", ")}
            {staff.length > 5 && ` and ${staff.length - 5} more`}.
          </p>
        )}
        <Stays
          stays={stays}
          presentFrom={presentFrom}
          together={count > 1}
          onChange={onPresentFrom}
        />
      </WithSide>
    </>
  );
}

export const NamesError = ({ onRetry }: { onRetry: () => void }) => (
  <>
    <Steps now={1} />
    <LoadError onRetry={onRetry} />
  </>
);
