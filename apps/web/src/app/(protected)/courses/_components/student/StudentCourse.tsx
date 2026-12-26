"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ClassRow, type Outline } from "@/components/learn/ClassRow";
import { MessageButton } from "@/components/learn/MessageButton";
import { PanelLink } from "@/components/learn/PanelLink";
import { WorkRow } from "@/components/learn/WorkRow";
import { FoldedWeek } from "@/components/learn/FoldedWeek";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { areWeeks, toWeeks } from "@/lib/weeks";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";

import { marksHref } from "../../marks/_components/hrefs";
import { CourseHeader } from "./CourseHeader";
import { CourseSkeleton } from "./CourseSkeleton";

const OPEN_FOLDERS = 2;
const FIRST_ROWS = 10;
const CLOSED_FOLDERS = 3;

const courseHref = (id: string) => `/courses/detail?id=${id}`;
const missedIn = ({ classes }: Outline) =>
  classes.filter((item) => item.attended === false);

export function StudentCourse({
  courseId,
  single,
}: {
  courseId: string;
  /** The only course: there is no list to go back to. */
  single?: boolean;
}) {
  useHeading("Courses", single ? undefined : "/courses");
  const { data, error, refetch } = api.studentCourse.outline.useQuery({
    courseId,
  });
  const wantsMissed = useSearchParams().get("show") === "missed";
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  const showsMissed = wantsMissed && missedIn(data).length > 0;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CourseHeader outline={data} />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
        <div className="min-w-0">
          {showsMissed ? <Missed outline={data} /> : <Classes outline={data} />}
        </div>
        <aside>
          <People outline={data} />
          <Totals outline={data} showsMissed={showsMissed} />
        </aside>
      </div>
    </div>
  );
}

/** To catch up, the latest first. */
function Missed({ outline }: { outline: Outline }) {
  const { course, classes } = outline;
  return (
    <Section
      title="Classes you missed"
      aside={
        <SectionAction asChild>
          <Link href={courseHref(course.id)}>All {classes.length} classes</Link>
        </SectionAction>
      }
    >
      <Rows>
        {missedIn(outline).map((item) => (
          // The heading says already that it was missed.
          <ClassRow
            key={item.id}
            courseId={course.id}
            item={{ ...item, attended: null }}
          />
        ))}
      </Rows>
    </Section>
  );
}

function Classes({ outline }: { outline: Outline }) {
  const { course, classes, coming, otherWork } = outline;
  const [all, setAll] = useState(false);
  const [allFolders, setAllFolders] = useState(false);
  const folders = useMemo(() => toWeeks(classes), [classes]);
  const open = all ? folders : folders.slice(0, OPEN_FOLDERS);
  const folded = all ? [] : folders.slice(OPEN_FOLDERS);
  const closed =
    allFolders || folded.length <= CLOSED_FOLDERS + 1
      ? folded
      : folded.slice(0, CLOSED_FOLDERS);
  const cut = !all && open.some((folder) => folder.classes.length > FIRST_ROWS);

  return (
    <>
      {coming.length > 0 && (
        <Section title="Coming up">
          <Rows>
            {coming.slice(0, 3).map((item) => (
              <ClassRow key={item.id} courseId={course.id} item={item} />
            ))}
          </Rows>
        </Section>
      )}
      {classes.length === 0 && (
        <Section title="Classes">
          <EmptyState thing="calendar" title="No class yet">
            You get a notice when the first one is up.
          </EmptyState>
        </Section>
      )}
      {open.map((folder, index) => (
        <Section
          key={folder.id}
          title={folder.title}
          aside={
            index === 0 &&
            (folded.length > 0 || cut) && (
              <SectionAction onClick={() => setAll(true)}>
                All {classes.length} classes
              </SectionAction>
            )
          }
        >
          <Rows>
            {folder.classes
              .slice(0, all ? undefined : FIRST_ROWS)
              .map((item) => (
                <ClassRow
                  key={item.id}
                  courseId={course.id}
                  item={item}
                  next={item.id === classes[0]?.id}
                />
              ))}
          </Rows>
        </Section>
      ))}
      {folded.length > 0 && (
        <div className="divide-line border-line mt-6 divide-y border-y">
          {closed.map((folder) => (
            <FoldedWeek key={folder.id} week={folder}>
              {folder.classes.map((item) => (
                <ClassRow key={item.id} courseId={course.id} item={item} />
              ))}
            </FoldedWeek>
          ))}
        </div>
      )}
      {closed.length < folded.length && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAllFolders(true)}
        >
          Show all {folders.length}
          {areWeeks(folders) && " weeks"}
        </Button>
      )}
      {otherWork.length > 0 && (
        <Section title="Other assignments">
          <Rows>
            {otherWork.map(({ id, title, dueDate, status }) => (
              <WorkRow
                key={id}
                id={id}
                title={title}
                dueDate={dueDate}
                status={status}
                classNumber={null}
                course={course}
                showCourse={false}
              />
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}

function People({ outline: { teacher, mentor } }: { outline: Outline }) {
  const people = [
    { ...teacher, role: "Instructor" },
    ...(mentor && mentor.id !== teacher.id
      ? [{ ...mentor, role: "Your mentor" }]
      : []),
  ];
  return (
    <Section title="People">
      <Rows>
        {people.map((person) => (
          <Row
            key={person.id}
            lead={
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={44}
              />
            }
            title={person.name}
            facts={person.role}
          >
            <MessageButton userId={person.id} name={person.name} />
          </Row>
        ))}
      </Rows>
    </Section>
  );
}

function Totals({
  outline,
  showsMissed,
}: {
  outline: Outline;
  showsMissed: boolean;
}) {
  const { course, classes, totals } = outline;
  const missed = missedIn(outline).length;
  const taken = classes.filter((item) => item.attended !== null);
  const attended = taken.filter((item) => item.attended).length;
  const facts = [
    ...(totals.work > 0
      ? [
          { name: "Assignments to do", value: totals.todo },
          { name: "With your mentor", value: totals.waiting },
          { name: "Marked", value: totals.marked },
        ]
      : []),
    ...(totals.average !== null
      ? [
          {
            name: "Average mark",
            value: <OutOf value={totals.average} of={10} />,
          },
        ]
      : []),
    ...(taken.length > 0
      ? [
          {
            name: "Classes attended",
            value: <OutOf value={attended} of={taken.length} />,
          },
        ]
      : []),
  ];
  const { data: marks } = api.marks.own.useQuery({ courseId: course.id });
  const hasMarks = !!marks && marks.length > 0;
  if (facts.length === 0 && !hasMarks) return null;
  return (
    <Panel title="Your progress" className="mt-6">
      <Facts items={facts} />
      {hasMarks && (
        <div className="border-line mt-2 border-t pt-3.5 text-[0.90625rem] font-[550]">
          <PanelLink href={marksHref(course.id)}>Your marks</PanelLink>
        </div>
      )}
      {missed > 0 && !showsMissed && (
        <div className="border-line mt-2 border-t pt-3.5 text-[0.90625rem] font-[550]">
          <PanelLink href={`${courseHref(course.id)}&show=missed`}>
            {missed === 1
              ? "The class you missed"
              : `The ${missed} classes you missed`}
          </PanelLink>
        </div>
      )}
    </Panel>
  );
}
