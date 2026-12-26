"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, UserRoundPlus, Users } from "lucide-react";

import { CoursePicker, scopesOf } from "@/components/learn/CoursePicker";
import { newWorkHref } from "@/components/teach/work-links";
import { groupCourses, inTeachingOrder } from "@/lib/batches";
import { hasName } from "@/lib/class-names";
import { useKeepsRight } from "@/lib/permissions/client";
import { capital, dayName } from "@/lib/when";
import { QUESTIONS_HREF } from "@/components/questions/words";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";

import { addListHref } from "../../../tutor/manage-users/_components/college/hrefs";
import { AddBar } from "./AddBar";
import { RecentClasses } from "./RecentClasses";
import { StaffHomeSkeleton } from "./StaffHomeSkeleton";
import { LookAt, ToMark, Unnamed } from "./StaffPanels";

export default function InstructorHome() {
  const teaching = api.home.teaching.useQuery();
  const canCreate = useKeepsRight("instructors_make_courses");
  const [chosen, setChosen] = useState<string>();
  const router = useRouter();

  const groups = useMemo(
    () => groupCourses(teaching.data?.courses ?? []),
    [teaching.data],
  );
  const scopes = useMemo(() => scopesOf(groups), [groups]);

  if (!teaching.data) {
    return teaching.isError ? (
      <LoadError onRetry={() => void teaching.refetch()} />
    ) : (
      <StaffHomeSkeleton />
    );
  }

  const scope = scopes.find(({ id }) => id === chosen) ?? scopes[0];
  if (!scope) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <EmptyState
          thing="books"
          title="No course yet"
          action={
            canCreate && (
              <Button asChild>
                <Link href="/courses?modal=create">Add a course</Link>
              </Button>
            )
          }
        >
          {canCreate
            ? "Classes, assignments and students all belong to a course."
            : "The admin of your college makes the courses."}
        </EmptyState>
      </div>
    );
  }

  const { courseIds } = scope;
  // "Batch-1" is only clear among batches of the same course.
  const shown = groups.filter(({ courses }) =>
    courses.some(({ id }) => courseIds.includes(id)),
  );
  const labels = new Map(
    shown.flatMap(({ courses }) =>
      courses.map(
        ({ id, title, label }) =>
          [id, shown.length > 1 ? title : label] as const,
      ),
    ),
  );
  const classes = inTeachingOrder(
    teaching.data.classes.filter(({ courseId }) =>
      courseIds.includes(courseId),
    ),
    labels,
  );
  const unnamed = classes.filter(({ title }) => !hasName(title));
  const places = courseIds.map((id) => ({ id, label: labels.get(id) ?? "" }));

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CoursePicker scopes={scopes} scope={scope} onChange={setChosen}>
        {classes.length > 0 && (
          <AddBar
            places={places}
            onNewWork={(courseId) => router.push(newWorkHref(courseId))}
          />
        )}
      </CoursePicker>
      {classes.length === 0 ? (
        <FirstSteps courseId={courseIds[0]!} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
          <div>
            <RecentClasses
              key={scope.id}
              classes={classes}
              labels={courseIds.length > 1 ? labels : null}
              onNewWork={({ courseId, id }) =>
                router.push(newWorkHref(courseId, id))
              }
            />
            <Questions
              courseIds={courseIds}
              labels={courseIds.length > 1 ? labels : null}
            />
          </div>
          <aside className="flex flex-col gap-4 max-lg:mt-7">
            <PeoplePanels courseIds={courseIds} />
            <Unnamed
              count={unnamed.length}
              href={`/courses/names?id=${unnamed[0]?.courseId}`}
            />
          </aside>
        </div>
      )}
    </div>
  );
}

function PeoplePanels({ courseIds }: { courseIds: string[] }) {
  const { data } = api.home.people.useQuery({ courseIds });
  if (!data) return null;
  return (
    <>
      <ToMark mentors={data.mentors} />
      <LookAt students={data.lookAt} />
    </>
  );
}

function Questions({
  courseIds,
  labels,
}: {
  courseIds: string[];
  labels: Map<string, string> | null;
}) {
  const { data } = api.home.questions.useQuery({ courseIds });
  if (!data?.length) return null;
  return (
    <Section
      title="Questions"
      aside={
        <SectionAction asChild>
          <Link href={QUESTIONS_HREF}>Show all</Link>
        </SectionAction>
      }
    >
      <Rows>
        {data.map(({ id, text, person, courseId, askedAt }) => (
          <Row
            key={id}
            lead={
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={40}
              />
            }
            title={
              <span className="line-clamp-3 whitespace-normal">{text}</span>
            }
            facts={[
              person.name,
              labels?.get(courseId),
              capital(dayName(askedAt)),
            ].filter(Boolean)}
          >
            <Button asChild variant="secondary">
              <Link href={`/doubts/${id}`} aria-label={`Answer ${person.name}`}>
                Answer
              </Link>
            </Button>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}

function FirstSteps({ courseId }: { courseId: string }) {
  const steps = [
    {
      icon: Plus,
      title: "Add your first class",
      text: "A name and a date are enough",
      action: "Add",
      href: `/courses/detail?id=${courseId}`,
    },
    {
      icon: Users,
      title: "Bring your students",
      text: "Paste names and roll numbers from any sheet",
      action: "Paste",
      href: addListHref(courseId),
    },
    {
      icon: UserRoundPlus,
      title: "Choose mentors",
      text: "Each of them looks after a part of the students",
      action: "Choose",
      href: `/courses/manage?id=${courseId}`,
    },
  ];
  return (
    <section className="max-w-[51.5rem]">
      <h2 className="text-section mb-2.5">First steps</h2>
      <Rows>
        {steps.map(({ icon: Icon, title, text, action, href }, index) => (
          <Row
            key={title}
            lead={
              <RowMark>
                <Icon aria-hidden />
              </RowMark>
            }
            title={title}
            facts={text}
          >
            <Button asChild variant={index === 0 ? "default" : "secondary"}>
              <Link href={href} aria-label={`${action}: ${title}`}>
                {action}
              </Link>
            </Button>
          </Row>
        ))}
      </Rows>
    </section>
  );
}
