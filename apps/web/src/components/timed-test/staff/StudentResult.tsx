"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { plural } from "@/lib/plural";
import { timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Label } from "@tutly/ui/label";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Skeleton } from "@tutly/ui/skeleton";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { formatMark, readRecord } from "@tutly/utils/papers";

import type { AnsweredQuestion } from "../AnswerList";
import { answerLines } from "../answer-text";
import { AnswerList, marksWords } from "../AnswerList";
import { plainText } from "../question-text";
import { Score } from "../Score";
import { MarksField } from "../setup/MarksField";
import { atMoment, minutesWords } from "../words";
import { firstName } from "./room";

type Loaded = RouterOutputs["papers"]["studentTest"];
type Test = NonNullable<Loaded["test"]>;
type Late = NonNullable<Test["late"]>;

/** Marks are a word that can be changed, with a note for the student. */
function ChangeMarks({
  question,
  isSaving,
  onSave,
}: {
  question: AnsweredQuestion;
  isSaving: boolean;
  /** `null` counts the answer again as the test does. */
  onSave: (points: number | null, note: string) => void;
}) {
  const { mark, note, number, points: most } = question;
  const [isOpen, setIsOpen] = useState(false);
  const [points, setPoints] = useState(mark);
  const [text, setText] = useState(note ?? "");
  const isTooMuch = points !== null && points > most;
  const save = (given: number | null) => {
    onSave(given, text.trim());
    setIsOpen(false);
  };
  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (!open) return;
        setPoints(mark);
        setText(note ?? "");
      }}
    >
      <PopoverTrigger
        aria-label={`Change the marks of question ${number}`}
        disabled={isSaving}
        className="bg-soft hover:bg-track focus-visible:outline-ring -mt-1 inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-[0.6875rem] pr-2 pl-3 text-[0.90625rem] font-medium transition-colors duration-150 focus-visible:outline-2"
      >
        {marksWords(question)}
        <ChevronDown aria-hidden className="text-muted-foreground size-3.75" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (points !== null && !isTooMuch) save(points);
          }}
          className="grid gap-3.5"
        >
          <div>
            <Label htmlFor={`marks-${number}`}>
              Marks, at most {formatMark(most)}
            </Label>
            <MarksField
              id={`marks-${number}`}
              autoFocus
              value={mark}
              aria-invalid={isTooMuch || undefined}
              onChange={setPoints}
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor={`note-${number}`}>A word for the student</Label>
            <Textarea
              id={`note-${number}`}
              value={text}
              maxLength={1_000}
              onChange={(event) => setText(event.currentTarget.value)}
              className="mt-2"
            />
          </div>
          <Button type="submit" disabled={points === null || isTooMuch}>
            Save
          </Button>
          {question.kind !== "TEXT" && (
            <button
              type="button"
              onClick={() => save(null)}
              className="text-muted-foreground hover:text-foreground text-small cursor-pointer font-medium"
            >
              Count it as the test does
            </button>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}

const change = (marks: number) =>
  marks > 0 ? `+${formatMark(marks)}` : formatMark(marks);

/** What came after the end, and what it would change. A person decides. */
function LatePanel({
  late,
  test,
  isMentor,
  isSaving,
  onDecide,
}: {
  late: Late;
  test: Test;
  isMentor: boolean;
  isSaving: boolean;
  onDecide: (isCounted: boolean) => void;
}) {
  const { answers, at, offlineSince, isCounted } = late;
  const minutes = Math.max(
    1,
    Math.round((at.getTime() - test.endsAt.getTime()) / 60_000),
  );
  const byNumber = new Map(
    test.questions?.map((question) => [question.number, question]),
  );
  const difference = answers.reduce(
    (sum, { markBefore, markWith }) =>
      sum + (markWith ?? 0) - (markBefore ?? 0),
    0,
  );
  const total = test.total;
  const isOne = answers.length === 1;
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel mb-7 px-4 pt-4.5 pb-5 md:px-6 md:pt-5 md:pb-5.5"
    >
      <h2 className="text-lg leading-[1.3] font-[650] tracking-[-0.02em]">
        {plural(answers.length, "answer")} arrived {minutesWords(minutes)} after
        the end
      </h2>
      <p className="text-muted-foreground mt-1.25 max-w-[62ch] text-[0.9375rem] leading-normal">
        {offlineSince &&
          `The internet was gone from ${timeOfDay(offlineSince)} to ${timeOfDay(at)}. `}
        The device says when each one was written, and nobody can check that
        clock.
      </p>
      <ul className="border-track divide-track mt-3 divide-y border-t">
        {answers.map(({ number, given, writtenAt, markBefore, markWith }) => {
          const question = byNumber.get(number);
          const words = question && answerLines(question, given);
          return (
            <li
              key={number}
              className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3.5 py-2.5"
            >
              <span className="bg-track text-muted-foreground grid size-8 place-items-center rounded-full text-[0.84375rem] font-semibold">
                {number}
              </span>
              <div className="min-w-0 leading-[1.4]">
                <p className="truncate font-semibold">
                  {question ? plainText(question.text) : `Question ${number}`}
                </p>
                <Parts className="text-muted-foreground text-small">
                  <span>{words ? words.join(", ") : "Empty"}</span>
                  {`written at ${timeOfDay(writtenAt)}`}
                </Parts>
              </div>
              <b className="font-semibold tabular-nums">
                {markWith === null
                  ? "To read"
                  : change(markWith - (markBefore ?? 0))}
              </b>
            </li>
          );
        })}
      </ul>
      <div className="border-track flex flex-wrap items-center gap-2.5 border-t pt-4">
        <p className="text-muted-foreground min-w-0 flex-1 max-md:basis-full">
          {isCounted !== null ? (
            isCounted ? (
              `${isOne ? "It was" : "They were"} counted.`
            ) : (
              `${isOne ? "It was" : "They were"} left out.`
            )
          ) : total === null ? (
            "The marks are complete when everything is read."
          ) : (
            <>
              <b className="text-foreground text-xl font-[650] tracking-[-0.03em]">
                {formatMark(total + difference)}
              </b>{" "}
              instead of {formatMark(total)} marks
            </>
          )}
        </p>
        {isCounted === null &&
          (isMentor ? (
            <p className="text-muted-foreground text-small">
              A teacher of the course decides.
            </p>
          ) : (
            // Both look the same, because the page does not suggest an answer.
            <>
              <Button
                variant="secondary"
                className="bg-track max-md:flex-1"
                disabled={isSaving}
                onClick={() => onDecide(false)}
              >
                {isOne ? "Leave it out" : "Leave them out"}
              </Button>
              <Button
                variant="secondary"
                className="bg-track max-md:flex-1"
                disabled={isSaving}
                onClick={() => onDecide(true)}
              >
                {isOne ? "Count it" : "Count them"}
              </Button>
            </>
          ))}
      </div>
    </section>
  );
}

function partsOf({ parts, questions }: Test) {
  return parts.flatMap((title, index) => {
    const own = (questions ?? []).filter(({ part }) => part === index);
    if (own.length === 0) return [];
    return [
      {
        title,
        points: own.reduce((sum, { mark }) => sum + (mark ?? 0), 0),
        max: own.reduce((sum, { points }) => sum + points, 0),
      },
    ];
  });
}

/** Everything about one student: marks, answers, and what was noticed. */
export function StudentResult({
  testId,
  username,
  isMentor,
  onChanged,
}: {
  testId: string;
  username: string;
  isMentor: boolean;
  onChanged: () => void;
}) {
  const router = useRouter();
  const { user } = useAuthSession();
  const [now] = useState(() => new Date());
  const { data, isError, refetch } = api.papers.studentTest.useQuery({
    testId,
    username,
  });
  const done = {
    onSuccess: () => {
      void refetch();
      onChanged();
    },
  };
  const give = api.papers.giveMarks.useMutation({
    ...done,
    onError: (error) => toast.failed("change the marks", error),
  });
  const decide = api.papers.decideLate.useMutation({
    ...done,
    onError: (error) => toast.failed("save this", error),
  });
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <div aria-hidden className="grid gap-5">
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    );
  const { student, test } = data;
  const name = firstName(student.name);
  const handedIn = test?.handedIn;
  const record = test ? readRecord(test.record) : [];
  return (
    <>
      <header className="mb-6.5 flex items-center gap-4">
        <PersonAvatar
          accountId={student.username}
          src={student.image}
          size={56}
        />
        <div className="min-w-0">
          <h1 className="text-title truncate">{student.name}</h1>
          <Parts className="text-muted-foreground">
            {student.username}
            {!test
              ? "Was not there"
              : handedIn
                ? handedIn.by === "teacher"
                  ? `${handedIn.teacher ?? "A teacher"} ended it ${atMoment(handedIn.at, now)}`
                  : `Handed in ${atMoment(handedIn.at, now)}`
                : "Is writing"}
          </Parts>
        </div>
      </header>
      {test && (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-7.5">
          <div className="min-w-0">
            {test.late && (
              <LatePanel
                late={test.late}
                test={test}
                isMentor={isMentor}
                isSaving={decide.isPending}
                onDecide={(isCounted) =>
                  decide.mutate({ testId, username, isCounted })
                }
              />
            )}
            {test.questions ? (
              <>
                <Score
                  total={
                    test.total ??
                    test.questions.reduce(
                      (sum, { mark }) => sum + (mark ?? 0),
                      0,
                    )
                  }
                  max={test.max ?? 0}
                  parts={partsOf(test)}
                />
                {test.total === null && (
                  <p className="text-muted-foreground text-small">
                    {plural(
                      test.questions.filter(({ mark }) => mark === null).length,
                      "answer",
                    )}{" "}
                    not read yet.
                  </p>
                )}
                <AnswerList
                  questions={test.questions}
                  teacher={{
                    id: user?.id ?? "",
                    name: "For the student",
                    image: null,
                  }}
                  who="Answer"
                  marks={(question) => (
                    <ChangeMarks
                      key={`${question.number}-${question.mark}`}
                      question={question}
                      isSaving={give.isPending}
                      onSave={(points, note) =>
                        give.mutate({
                          testId,
                          sittingId: test.sittingId,
                          number: question.number,
                          points,
                          note: note || undefined,
                        })
                      }
                    />
                  )}
                  onOpenCode={(id) =>
                    router.push(`/exercises/results?id=${id}`)
                  }
                />
              </>
            ) : (
              <p className="text-muted-foreground">
                {name} is still writing. The answers stand here once the test is
                handed in.
              </p>
            )}
          </div>
          <aside className="max-lg:mt-8">
            <Panel title="What was noticed">
              {record.length > 0 ? (
                <>
                  <ol>
                    {record.map(({ at, text }, index) => (
                      <li
                        key={index}
                        className="flex gap-3.5 py-1.25 text-[0.90625rem] leading-[1.4]"
                      >
                        <time
                          dateTime={at.toISOString()}
                          className="text-muted-foreground w-16 shrink-0"
                        >
                          {timeOfDay(at)}
                        </time>
                        <span className="min-w-0">{text}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-muted-foreground text-small mt-2.5">
                    {name} sees the same list.
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground text-[0.90625rem]">
                  The record was deleted.
                </p>
              )}
            </Panel>
          </aside>
        </div>
      )}
    </>
  );
}
