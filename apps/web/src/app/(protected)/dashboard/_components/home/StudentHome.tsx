"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Code,
  MessageCircle,
  NotebookPen,
  Play,
  UserRound,
} from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { ClassMark } from "@/components/learn/ClassMark";
import { classHref } from "@/components/learn/ClassRow";
import { CoursePicker } from "@/components/learn/CoursePicker";
import { MessageButton } from "@/components/learn/MessageButton";
import { WorkRow } from "@/components/learn/WorkRow";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { moduleEnabled } from "@tutly/auth/modules";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { classTitle } from "@tutly/utils/titles";

import { Lately } from "@/components/learn/Lately";
import { CodingPlatforms, ThisWeek, YourProgress } from "./StudentPanels";
import { StudentHomeSkeleton } from "./StudentHomeSkeleton";

export type StudentHomeData = RouterOutputs["home"]["student"];

export default function StudentHome() {
  const [chosen, setChosen] = useState<string>();
  const { data, isError, refetch } = api.home.student.useQuery(
    { courseId: chosen },
    { placeholderData: (previous) => previous },
  );
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <StudentHomeSkeleton />
    );
  }
  const { course } = data;
  if (!course) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <EmptyState thing="books" title="No course yet">
          Your college adds you to one, and then it shows up here.
        </EmptyState>
        <FirstSteps mentor={null} codes />
      </div>
    );
  }
  const codes = data.usesCode;
  const scopes = data.courses.map(({ id, title }) => ({
    id,
    title,
    detail: id === course.id ? (data.teacher?.name ?? "") : "",
    courseIds: [id],
  }));
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CoursePicker
        scopes={scopes}
        scope={scopes.find(({ id }) => id === course.id)!}
        onChange={setChosen}
      >
        {data.mentor && <Mentor mentor={data.mentor} />}
      </CoursePicker>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          <WatchNext data={data} courseId={course.id} />
          {data.isNew ? (
            <FirstSteps mentor={data.mentor} codes={codes} />
          ) : (
            <>
              <ToDo data={data} course={course} />
              <Lately courseId={course.id} />
            </>
          )}
        </div>
        <aside className="flex flex-col gap-4 max-lg:mt-7">
          <ThisWeek explain={data.isNew} codes={codes} />
          <YourProgress totals={data.totals} />
          {codes && <CodingPlatforms />}
        </aside>
      </div>
    </div>
  );
}

function Mentor({
  mentor,
}: {
  mentor: NonNullable<StudentHomeData["mentor"]>;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 max-md:w-full">
      <PersonAvatar accountId={mentor.id} src={mentor.image} size={40} />
      <p className="min-w-0 leading-[1.3] max-md:flex-1">
        <b className="block truncate font-semibold">{mentor.name}</b>
        <span className="text-muted-foreground block text-[0.84375rem]">
          Your mentor
        </span>
      </p>
      <MessageButton userId={mentor.id} name={mentor.name} />
    </div>
  );
}

function WatchNext({
  data: { watch, classCount },
  courseId,
}: {
  data: StudentHomeData;
  courseId: string;
}) {
  if (watch.length === 0) {
    return (
      <Section title="Watch next" className="mt-0">
        <EmptyState thing="calendar" title="No class yet">
          You get a notice when the first one is up.
        </EmptyState>
      </Section>
    );
  }
  return (
    <Section
      title="Watch next"
      className="mt-0"
      aside={
        classCount > watch.length && (
          <SectionAction asChild>
            <Link href={`/courses/detail?id=${courseId}`}>
              All {classCount}
            </Link>
          </SectionAction>
        )
      }
    >
      <Rows>
        {watch.map((item, index) => {
          const { id, number, title, tag, isLive, hasRecording } = item;
          const action = isLive ? "Join" : hasRecording ? "Watch" : "Open";
          return (
            <Row
              key={id}
              lead={<ClassMark number={number} />}
              title={classTitle(title)}
              facts={isLive ? "Live now" : capital(dayName(item.heldAt))}
            >
              {tag && (
                <Badge
                  variant="secondary"
                  className={
                    tag === "NEW" ? "bg-now text-[#17181c]" : undefined
                  }
                >
                  {tag === "NEW" ? "New" : "Missed"}
                </Badge>
              )}
              <Button
                asChild
                variant={index === 0 ? "default" : "secondary"}
                className="max-md:h-9 max-md:px-4"
              >
                <Link
                  href={classHref(courseId, id)}
                  aria-label={`${action} ${classTitle(title)}`}
                >
                  {action === "Watch" && <Play className="fill-current" />}
                  {action}
                </Link>
              </Button>
            </Row>
          );
        })}
      </Rows>
    </Section>
  );
}

function ToDo({
  data: { todo, openWork },
  course,
}: {
  data: StudentHomeData;
  course: { id: string; title: string };
}) {
  return (
    <Section
      title="To do"
      aside={
        openWork > todo.length && (
          <SectionAction asChild>
            <Link href="/assignments">All {openWork}</Link>
          </SectionAction>
        )
      }
    >
      <Rows>
        {todo.map(({ hasStarted, ...work }) => (
          <WorkRow
            key={work.id}
            {...work}
            status={{ kind: "todo", started: hasStarted }}
            course={course}
            showCourse={false}
          />
        ))}
        {todo.length === 0 && (
          <Row
            lead={
              <RowMark>
                <Check aria-hidden />
              </RowMark>
            }
            title="Everything is handed in"
            facts="New assignments show up here"
          />
        )}
      </Rows>
    </Section>
  );
}

function FirstSteps({
  mentor,
  codes,
}: {
  mentor: StudentHomeData["mentor"];
  /** Playgrounds are for writing code. */
  codes: boolean;
}) {
  const { user } = useAuthSession();
  const hasPlaygrounds = codes && moduleEnabled(user?.organization, "code");
  const steps = [
    {
      icon: UserRound,
      title: "Add your picture",
      text: "Your class sees it in chats",
      action: "Add",
      href: "/profile",
    },
    {
      icon: NotebookPen,
      title: "Write your first note",
      text: "Only you can read it",
      action: "Write",
      href: "/notes",
    },
    ...(hasPlaygrounds
      ? [
          {
            icon: Code,
            title: "Open a playground",
            text: "Try some code, nothing can break",
            action: "Open",
            href: "/playgrounds",
          },
        ]
      : []),
  ];
  return (
    <Section title="First steps">
      <Rows>
        {mentor && (
          <Row
            lead={
              <RowMark>
                <MessageCircle aria-hidden />
              </RowMark>
            }
            title="Say hello to your mentor"
            facts={`${mentor.name} answers your questions`}
          >
            <MessageButton userId={mentor.id} name={mentor.name} />
          </Row>
        )}
        {steps.map(({ icon: Icon, title, text, action, href }) => (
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
            <Button asChild size="sm" variant="secondary">
              <Link href={href} aria-label={`${action}: ${title}`}>
                {action}
              </Link>
            </Button>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}
