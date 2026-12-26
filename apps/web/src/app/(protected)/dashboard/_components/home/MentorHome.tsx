"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, Check, CircleDashed, Send } from "lucide-react";

import { CoursePicker } from "@/components/learn/CoursePicker";
import { capital, dayName, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { cn } from "@tutly/utils";

import { LastClass, PresentLines } from "./MentorPanels";
import { StaffHomeSkeleton } from "./StaffHomeSkeleton";
import { WhoNeedsYou } from "./WhoNeedsYou";

const SUBMISSIONS = "/tutor/assignments/submissions";

export default function MentorHome() {
  const { data: groups, isError, refetch } = api.home.groups.useQuery();
  const [chosen, setChosen] = useState<string>();
  if (!groups) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <StaffHomeSkeleton />
    );
  }
  // The newest course can still be empty, so the largest group comes first.
  const [largest] = [...groups].sort((a, b) => b.students - a.students);
  const group = groups.find(({ id }) => id === chosen) ?? largest;
  if (!group) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <EmptyState thing="books" title="No students yet">
          The instructor of a course chooses who you look after.
        </EmptyState>
      </div>
    );
  }
  const scopes = groups.map(({ id, title, students, inCourse }) => ({
    id,
    title,
    detail: `Your group, ${students} of ${inCourse} students`,
    courseIds: [id],
  }));
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CoursePicker
        scopes={scopes}
        scope={scopes.find(({ id }) => id === group.id)!}
        onChange={setChosen}
      >
        {group.chatId && (
          <Button
            asChild
            size="sm"
            variant="secondary"
            className="max-md:h-11 max-md:w-full"
          >
            <Link href={`/community?g=${group.chatId}`}>
              <Send />
              Message all
            </Link>
          </Button>
        )}
      </CoursePicker>
      <div
        key={group.id}
        className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_21.5rem]"
      >
        <div>
          <WhoNeedsYou courseId={group.id} />
          <ToMark courseId={group.id} />
        </div>
        <Panels courseId={group.id} />
      </div>
    </div>
  );
}

function Panels({ courseId }: { courseId: string }) {
  const { data } = api.home.present.useQuery({ courseId });
  if (!data?.last) return null;
  return (
    <aside className="flex flex-col gap-4 max-lg:mt-7">
      <LastClass last={data.last} />
      <PresentLines classes={data.classes} />
    </aside>
  );
}

type HandIn = RouterOutputs["home"]["toMark"]["items"][number];

function ToMark({ courseId }: { courseId: string }) {
  const { data } = api.home.toMark.useQuery({ courseId });
  if (!data) return null;
  const { total, older, items } = data;
  return (
    <Section
      title="To mark"
      aside={
        total > items.length && (
          <SectionAction asChild>
            <Link href={SUBMISSIONS}>All {total}</Link>
          </SectionAction>
        )
      }
    >
      <Rows>
        {items.map((item) => (
          <HandInRow key={item.submissionId} item={item} />
        ))}
        {items.length === 0 && (
          <Row
            lead={
              <RowMark>
                <Check aria-hidden />
              </RowMark>
            }
            title="Everything new is marked"
            facts="New work shows up here"
          />
        )}
      </Rows>
      {older > 0 && (
        <div className="border-line rounded-panel mt-6 flex items-center gap-3.5 border px-4 py-3.5">
          <Archive
            className="text-muted-foreground size-5 shrink-0"
            aria-hidden
          />
          <p className="min-w-0 flex-1 text-[0.9375rem] font-semibold">
            {older === 1
              ? "1 older hand-in has no mark"
              : `${older} older hand-ins have no mark`}
            <span className="text-muted-foreground text-small block font-normal">
              From more than 30 days ago
            </span>
          </p>
          <SectionAction asChild>
            <Link href={SUBMISSIONS}>Look at them</Link>
          </SectionAction>
        </div>
      )}
    </Section>
  );
}

function HandInRow({
  item: { submissionId, person, work, submittedAt, tests },
}: {
  item: HandIn;
}) {
  return (
    <Row
      className="max-md:items-start"
      lead={<PersonAvatar accountId={person.id} src={person.image} size={42} />}
      title={person.name}
      facts={[
        work.topic ?? work.title,
        `${capital(dayName(submittedAt))}, ${timeOfDay(submittedAt)}`,
      ]}
      below={tests && <Tests {...tests} className="mt-1 md:hidden" />}
    >
      {tests && <Tests {...tests} className="max-md:hidden" />}
      <Button asChild size="sm" variant="secondary">
        <Link
          href={`/assignments/evaluate?id=${work.id}&submissionId=${submissionId}`}
          aria-label={`Mark ${work.title} of ${person.name}`}
        >
          Mark
        </Link>
      </Button>
    </Row>
  );
}

function Tests({
  passed,
  total,
  className,
}: NonNullable<HandIn["tests"]> & { className?: string }) {
  return (
    <span
      className={cn(
        "text-muted-foreground text-small flex items-center gap-1.5",
        className,
      )}
    >
      {passed === total ? (
        <Check className="text-success size-4" aria-hidden />
      ) : (
        <CircleDashed className="size-4" aria-hidden />
      )}
      {passed} of {total} tests
    </span>
  );
}
