"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, CircleDashed, Clock } from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { classHref, markWords } from "@/components/learn/ClassRow";
import { MessageButton } from "@/components/learn/MessageButton";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { classTitle } from "@tutly/utils/titles";

import { reportHref } from "./hrefs";
import { ReportSkeleton } from "./ReportSkeleton";

type Student = RouterOutputs["reports"]["student"];

const FIRST = 5;

export function OneStudent({
  courseId,
  username,
}: {
  courseId: string;
  username: string;
}) {
  useHeading("Students", reportHref(courseId, "students"));
  const { data, error, refetch } = api.reports.student.useQuery({
    courseId,
    username,
  });
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  const { person, mentor } = data;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <header className="flex flex-wrap items-center gap-4">
        <PersonAvatar accountId={person.id} src={person.image} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:text-[1.625rem]">
            {person.name}
          </h1>
          <Parts className="text-muted-foreground mt-0.75">
            {person.username}
            {mentor && `Mentor: ${mentor.name}`}
          </Parts>
        </div>
        <MessageButton userId={person.id} name={person.name} />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          <Work student={data} />
          <Missed courseId={courseId} classes={data.missed} />
        </div>
        <aside className="flex flex-col gap-4 max-lg:mt-7 lg:mt-9">
          <Results student={data} />
        </aside>
      </div>
    </div>
  );
}

function Work({ student: { assignments, person } }: { student: Student }) {
  const [all, setAll] = useState(false);
  if (assignments.length === 0) return null;
  return (
    <Section
      title="Assignments"
      aside={
        !all &&
        assignments.length > FIRST && (
          <SectionAction onClick={() => setAll(true)}>
            All {assignments.length}
          </SectionAction>
        )
      }
    >
      <Rows>
        {assignments.slice(0, all ? undefined : FIRST).map((item) => {
          const { mark, handedInAt, tests, hasStarted } = item;
          const Icon = mark ? Check : handedInAt ? Clock : CircleDashed;
          return (
            <Row
              key={item.id}
              lead={
                <RowMark>
                  <Icon aria-hidden />
                </RowMark>
              }
              title={
                handedInAt ? (
                  <Link
                    href={`/assignments/evaluate?${new URLSearchParams({ id: item.id, username: person.username }).toString()}`}
                    className="line-clamp-2 whitespace-normal underline-offset-4 hover:underline"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <span className="line-clamp-2 whitespace-normal">
                    {item.title}
                  </span>
                )
              }
              facts={[
                item.classNumber && `Class ${item.classNumber}`,
                handedInAt && `Handed in ${dayName(handedInAt)}`,
                tests && `${tests.passed} of ${tests.total} tests pass`,
              ]}
            >
              <span className="text-muted-foreground text-small shrink-0 text-right">
                {mark ? (
                  <b className="text-foreground text-[0.9375rem] font-semibold">
                    {markWords(mark.score, mark.maxScore)}
                  </b>
                ) : handedInAt ? (
                  "To mark"
                ) : hasStarted ? (
                  "Started"
                ) : (
                  "Not handed in"
                )}
              </span>
            </Row>
          );
        })}
      </Rows>
    </Section>
  );
}

const recordingWords = (opened: boolean) =>
  opened ? "Opened the recording" : "Recording not opened";

function Missed({
  courseId,
  classes,
}: {
  courseId: string;
  classes: Student["missed"];
}) {
  const [all, setAll] = useState(false);
  if (classes.length === 0) return null;
  return (
    <Section
      title="Missed classes"
      aside={
        !all &&
        classes.length > FIRST && (
          <SectionAction onClick={() => setAll(true)}>
            All {classes.length}
          </SectionAction>
        )
      }
    >
      <Rows>
        {classes
          .slice(0, all ? undefined : FIRST)
          .map(({ id, number, title, heldAt, openedRecording }) => (
            <li key={id}>
              <Link
                href={classHref(courseId, id)}
                className="group flex items-center gap-3 rounded-lg py-3.25 md:gap-3.5"
              >
                <ClassMark number={number} />
                <span className="min-w-0 flex-1">
                  <span className="text-item line-clamp-2 underline-offset-4 group-hover:underline">
                    {classTitle(title)}
                  </span>
                  <Parts className="text-muted-foreground text-small">
                    {capital(dayName(heldAt))}
                    {openedRecording !== null && (
                      <span className="md:hidden">
                        {recordingWords(openedRecording)}
                      </span>
                    )}
                  </Parts>
                </span>
                {openedRecording !== null && (
                  <span className="text-muted-foreground text-small text-right max-md:hidden">
                    {recordingWords(openedRecording)}
                  </span>
                )}
                <ChevronRight
                  aria-hidden
                  className="text-muted-foreground size-4.25 shrink-0"
                />
              </Link>
            </li>
          ))}
      </Rows>
    </Section>
  );
}

function Results({ student }: { student: Student }) {
  const { attended, held, handedIn, work, average, points, lastHere } = student;
  const facts = [
    work > 0 && {
      name: "Handed in",
      value: <OutOf value={handedIn} of={work} />,
    },
    average !== null && {
      name: "Average mark",
      value: <OutOf value={average} of={10} />,
    },
    points !== null && { name: "Marks", value: points },
    {
      name: "Last here",
      value: lastHere ? capital(dayName(lastHere)) : "Never",
    },
  ].filter((fact) => fact !== false);
  return (
    <>
      {held > 0 && (
        <Panel title="Attendance">
          <Progress value={attended} max={held} label="Classes attended" />
          <p className="text-muted-foreground mt-2.5 text-[0.90625rem]">
            {attended} of {held} classes
          </p>
        </Panel>
      )}
      <Panel title="Results">
        <Facts items={facts} />
      </Panel>
    </>
  );
}
