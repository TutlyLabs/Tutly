"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, ChevronUp, Play } from "lucide-react";

import type { RouterOutputs } from "@/trpc/react";
import { More } from "@/components/More";
import { useHeading } from "@/components/shell/heading";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { formatDurationSeconds } from "@tutly/utils";

import { AnswerField } from "./AnswerField";
import { secondHref } from "./words";

type Item = RouterOutputs["home"]["allQuestions"]["items"][number];

const ALL = "all";
/** What is answered here stays in its place until the page is left. */
const WHILE_HERE = { staleTime: Infinity, gcTime: 0 } as const;

/** Everything that waits for a teacher. Who has waited longest is on top. */
export function AllQuestions() {
  useHeading("Questions", "/dashboard");
  const [tab, setTab] = useState(ALL);
  const teaching = api.home.teaching.useQuery();
  const counts = api.home.questionCounts.useQuery();
  const input = tab === ALL ? {} : { courseIds: [tab] };
  const waiting = useQuestions(input, false);
  const mates = useQuestions(input, true);

  const titles = new Map(
    teaching.data?.courses.map(({ id, title }) => [id, title]),
  );
  const courses = (counts.data ?? []).filter(({ courseId }) =>
    titles.has(courseId),
  );
  const all = courses.reduce((sum, course) => sum + course.waiting, 0);
  const isLoading = !waiting.data || !mates.data;
  const failed = [waiting, mates].find((query) => query.isError);
  const isEmpty = !isLoading && waiting.items.length + mates.items.length === 0;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="sr-only">Questions</h1>
      <div className="max-w-[53.75rem]">
        {courses.length > 1 && (
          <TabRow
            tabs={[
              { name: ALL, label: "All courses", count: all || undefined },
              ...courses.map(({ courseId, waiting: count }) => ({
                name: courseId,
                label: titles.get(courseId) ?? "",
                count: count || undefined,
              })),
            ]}
            value={tab}
            onChange={setTab}
            label="Courses"
            className="mb-6.5"
          />
        )}
        {failed && isLoading ? (
          <LoadError onRetry={() => void failed.refetch()} />
        ) : isLoading ? (
          <QuestionsSkeleton />
        ) : isEmpty ? (
          <EmptyPage thing="speech" title="Every question has an answer">
            New ones stand here and on your home.
          </EmptyPage>
        ) : (
          <>
            {waiting.items.length > 0 && (
              <Section title="No answer yet" className="mt-0">
                <Waiting key={tab} questions={waiting.items} />
                {waiting.more}
              </Section>
            )}
            {mates.items.length > 0 && (
              <Section
                title="Answered by classmates"
                className={waiting.items.length === 0 ? "mt-0" : undefined}
              >
                <ul className="divide-line divide-y">
                  {mates.items.map((question) => (
                    <MateRow key={question.id} question={question} />
                  ))}
                </ul>
                {mates.more}
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function useQuestions(input: { courseIds?: string[] }, areMates: boolean) {
  const query = api.home.allQuestions.useInfiniteQuery(
    { ...input, mates: areMates },
    { getNextPageParam: (page) => page.nextCursor, ...WHILE_HERE },
  );
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  return {
    ...query,
    items,
    more: query.hasNextPage && (
      <More key={items.length} onReach={() => void query.fetchNextPage()} />
    ),
  };
}

function Waiting({ questions }: { questions: Item[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [answered, setAnswered] = useState<Map<string, string>>(new Map());
  const list = useRef<HTMLUListElement>(null);

  const onSent = (id: string, text: string) => {
    setAnswered((now) => new Map(now).set(id, text));
    setOpenId(null);
    // On to the next one that waits, or back to the first.
    const at = questions.findIndex((question) => question.id === id);
    const next = [...questions.slice(at + 1), ...questions.slice(0, at)].find(
      (question) => question.id !== id && !answered.has(question.id),
    );
    setTimeout(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-answer="${next?.id}"]`)
        ?.focus(),
    );
  };
  return (
    <ul ref={list} className="divide-line divide-y">
      {questions.map((question) => {
        const { id, person } = question;
        const said = answered.get(id);
        if (id === openId) {
          return (
            <OpenRow
              key={id}
              question={question}
              onClose={() => setOpenId(null)}
              onSent={(text) => onSent(id, text)}
            />
          );
        }
        return (
          <li key={id} className="flex items-center gap-3 py-3.25 md:gap-3.5">
            <PersonAvatar accountId={person.id} src={person.image} size={44} />
            <div className="min-w-0 flex-1">
              <Link
                href={`/doubts/${id}`}
                className="text-item line-clamp-4 max-w-[58ch] leading-[1.4] underline-offset-3 hover:underline"
              >
                {question.text}
              </Link>
              {said === undefined ? (
                <Facts question={question} />
              ) : (
                <p className="text-muted-foreground text-small line-clamp-2">
                  You: {said}
                </p>
              )}
            </div>
            {said === undefined ? (
              <Button
                variant="secondary"
                data-answer={id}
                aria-label={`Answer ${person.name}`}
                onClick={() => setOpenId(id)}
                className="shrink-0"
              >
                Answer
              </Button>
            ) : (
              <span className="bg-soft grid size-9 shrink-0 place-items-center rounded-full">
                <Check className="size-4.5" aria-hidden />
                <span className="sr-only">Answered</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function OpenRow({
  question,
  onClose,
  onSent,
}: {
  question: Item;
  onClose: () => void;
  onSent: (text: string) => void;
}) {
  const { id, person, text, course, class: cls, atSec } = question;
  return (
    <li
      data-slot="panel"
      className="bg-panel rounded-[1.125rem] border-transparent! p-4 md:-mx-4"
    >
      <div className="flex gap-3.5">
        <PersonAvatar accountId={person.id} src={person.image} size={44} />
        <div className="min-w-0 flex-1 leading-[1.4]">
          <p className="font-semibold break-words">{text}</p>
          <Facts question={question} />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-muted-foreground hover:text-foreground hover:bg-track -mt-1 -mr-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full"
        >
          <ChevronUp className="size-4.75" aria-hidden />
        </button>
      </div>
      <div className="mt-3.5 md:pl-14.5">
        <AnswerField
          autoFocus
          questionId={id}
          hint="Write an answer"
          label={`Your answer to ${person.name}`}
          onSent={onSent}
        />
        {cls && (
          <Button
            asChild
            size="sm"
            variant="secondary"
            className="bg-track mt-2.5"
          >
            {/* The answer that is being written stays open. */}
            <Link
              href={secondHref(course.id, cls.id, atSec)}
              target="_blank"
              rel="noopener"
            >
              <Play className="fill-current" aria-hidden />
              {atSec
                ? `Watch from ${formatDurationSeconds(atSec)}`
                : "Open the class"}
            </Link>
          </Button>
        )}
      </div>
    </li>
  );
}

const Facts = ({
  question: { person, course, class: cls, askedAt },
}: {
  question: Item;
}) => (
  <Parts className="text-muted-foreground text-small">
    <span>{person.name}</span>
    <span>{course.title}</span>
    {cls?.number && <span>Class {cls.number}</span>}
    <span>{capital(dayName(askedAt))}</span>
  </Parts>
);

/** What classmates wrote stands in the row, so that a wrong answer is seen. */
function MateRow({
  question: { id, person, text, answer },
}: {
  question: Item;
}) {
  return (
    <li className="relative flex items-center gap-3 py-3.25 md:gap-3.5">
      <PersonAvatar accountId={person.id} src={person.image} size={44} />
      <div className="min-w-0 flex-1">
        <Link
          href={`/doubts/${id}`}
          className="text-item line-clamp-4 max-w-[58ch] leading-[1.4] after:absolute after:inset-0"
        >
          {text}
        </Link>
        {answer && (
          <p className="text-muted-foreground text-small line-clamp-2">
            {answer.by}: {answer.text}
          </p>
        )}
      </div>
      <ChevronRight
        className="text-muted-foreground size-4.5 shrink-0"
        aria-hidden
      />
    </li>
  );
}

function QuestionsSkeleton() {
  return (
    <div aria-busy className="space-y-6">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex items-center gap-3.5">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3.5 w-2/5" />
          </div>
          <Skeleton className="h-10 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}
