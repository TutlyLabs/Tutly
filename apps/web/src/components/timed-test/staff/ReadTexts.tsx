"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Lock } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Progress } from "@tutly/ui/progress";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import { formatMark, marksInWords } from "@tutly/utils/papers";

import type { ResultQuestion, Results } from "./results";
import { plainText } from "../question-text";
import { QuestionBody } from "../QuestionText";
import { markChoices, unreadIn } from "./results";

type Answer = { points: number | null; note: string };

/** One question for all students, without names, marks by key. */
function Reading({
  testId,
  results,
  question,
  onRead,
}: {
  testId: string;
  results: Results;
  question: ResultQuestion;
  /** Every answer to this question has marks. */
  onRead: () => void;
}) {
  const { item, number, part, points, text, sample } = question;
  const { data, isError, refetch } = api.papers.answersToRead.useQuery(
    { testId, item },
    { staleTime: Infinity, refetchOnWindowFocus: false },
  );
  const [given, setGiven] = useState<Record<string, Answer>>({});
  const [at, setAt] = useState<number | null>(null);
  const [draft, setDraft] = useState<Answer>({ points: null, note: "" });
  const give = api.papers.giveMarks.useMutation({
    onError: (error) => toast.failed("save these marks", error),
  });
  const choices = markChoices(points);

  const answers = (data ?? []).map((answer) => ({
    ...answer,
    ...given[answer.sittingId],
  }));
  const firstUnread = answers.findIndex((answer) => answer.points === null);
  const place = at ?? Math.max(0, firstUnread);
  const answer = answers[place];
  const read = answers.filter((one) => one.points !== null).length;
  const current = answer?.sittingId;
  const shown =
    draft.points === null && draft.note === "" && answer?.points != null
      ? { points: answer.points, note: answer.note ?? "" }
      : draft;

  const next = () => {
    if (!answer || shown.points === null || give.isPending) return;
    const saved = { points: shown.points, note: shown.note.trim() };
    give.mutate(
      {
        testId,
        sittingId: answer.sittingId,
        number: answer.number,
        points: saved.points,
        note: saved.note || undefined,
      },
      {
        onSuccess: () => {
          const all = { ...given, [answer.sittingId]: saved };
          setGiven(all);
          setDraft({ points: null, note: "" });
          const isOpen = (index: number) => {
            const one = data![index]!;
            return (all[one.sittingId] ?? one).points === null;
          };
          const places = data!.map((_, index) => index);
          const following =
            places.find((index) => index > place && isOpen(index)) ??
            places.find(isOpen);
          if (following === undefined) onRead();
          else setAt(following);
        },
      },
    );
  };

  const press = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    press.current = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const isTyping = Boolean(target?.closest("input, textarea"));
      // The tab that led here and the marks keep the focus after a click.
      const button = target?.closest("a, button");
      const isFree = !button || button.matches("[role=tab], [role=radio]");
      if (event.key === "Enter" && isFree) {
        event.preventDefault();
        next();
        return;
      }
      const choice = isTyping ? undefined : choices[Number(event.key) - 1];
      if (choice !== undefined) setDraft({ ...shown, points: choice });
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press.current(event);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-7.5">
      <div className="min-w-0">
        <Parts className="text-muted-foreground text-[0.90625rem]">
          {results.parts[part] && <span>{results.parts[part]}</span>}
          {`Question ${number}`}
          {marksInWords(points)}
        </Parts>
        <h1 className="mt-2 mb-5 text-[1.375rem] leading-[1.35] font-semibold tracking-[-0.025em]">
          {plainText(text)}
        </h1>
        <QuestionBody text={text} />
        {isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : !data ? (
          <Skeleton className="rounded-panel h-40" />
        ) : !answer ? (
          <p className="text-muted-foreground">Nobody wrote anything here.</p>
        ) : (
          <>
            <article
              key={current}
              aria-live="polite"
              className="bg-panel rounded-panel px-6 py-5.5 text-lg leading-[1.6] break-words whitespace-pre-line"
            >
              {answer.answer}
            </article>
            <div className="mt-4.5 flex flex-wrap items-center gap-3">
              <div
                role="radiogroup"
                aria-label="Marks"
                className="flex flex-wrap gap-1.5 max-md:w-full"
              >
                {choices.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    role="radio"
                    aria-checked={choice === shown.points}
                    onClick={() => setDraft({ ...shown, points: choice })}
                    className={cn(
                      "h-11.5 min-w-13 cursor-pointer rounded-full px-3 text-[0.9375rem] font-semibold transition-colors duration-150 max-md:flex-1",
                      choice === shown.points
                        ? "bg-primary text-primary-foreground"
                        : "bg-soft hover:bg-track",
                    )}
                  >
                    {formatMark(choice)}
                  </button>
                ))}
              </div>
              <Input
                value={shown.note}
                maxLength={1_000}
                autoComplete="off"
                aria-label="A word for the student"
                placeholder="A word for the student, if you like"
                onChange={(event) =>
                  setDraft({ ...shown, note: event.currentTarget.value })
                }
                className="h-11.5 min-w-48 flex-1 max-md:w-full max-md:flex-none"
              />
              <Button
                disabled={shown.points === null || give.isPending}
                onClick={next}
                className="h-11.5 max-md:w-full"
              >
                Next text
                <ArrowRight />
              </Button>
            </div>
            <div className="text-muted-foreground text-small mt-4.5 flex items-start justify-between gap-4">
              <p className="flex items-start gap-2">
                <Lock aria-hidden className="mt-0.75 size-3.75 shrink-0" />
                <span>
                  <span className="max-md:hidden">
                    Keys 1 to {choices.length} give the marks, Enter goes
                    on.{" "}
                  </span>
                  Names are left out here, so that nobody is marked by who they
                  are.
                </span>
              </p>
              {place > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAt(place - 1);
                    setDraft({ points: null, note: "" });
                  }}
                  className="hover:text-foreground flex shrink-0 cursor-pointer items-center gap-1.5 font-medium"
                >
                  <ArrowLeft aria-hidden className="size-4" />
                  Back
                </button>
              )}
            </div>
          </>
        )}
      </div>
      <aside className="max-lg:mt-8">
        <Panel>
          <p className="text-muted-foreground mb-2.5 text-[0.9375rem]">
            <b className="text-foreground text-2xl font-[650] tracking-[-0.035em]">
              {read}
            </b>{" "}
            of {answers.length} read
          </p>
          <Progress
            value={read}
            max={Math.max(1, answers.length)}
            label="Read"
          />
          {sample && (
            <>
              <h2 className="mt-5 mb-1 font-semibold">A good answer</h2>
              <p className="text-muted-foreground text-[0.90625rem] leading-normal whitespace-pre-line">
                {sample}
              </p>
            </>
          )}
        </Panel>
      </aside>
    </div>
  );
}

/** The texts, question by question, those with something to read first. */
export function ReadTexts({
  testId,
  results,
  onChanged,
  onDone,
}: {
  testId: string;
  results: Results;
  onChanged: () => void;
  onDone: () => void;
}) {
  const texts = results.questions.filter(({ kind }) => kind === "TEXT");
  // Fixed at the beginning: it must not jump while marks are given.
  const [open] = useState(() =>
    texts.flatMap(({ item }) =>
      unreadIn(results.rows, item) > 0 ? [item] : [],
    ),
  );
  const [at, setAt] = useState(0);
  const shown = texts.find(({ item }) => item === open[at]);
  if (texts.length === 0 || !shown)
    return (
      <EmptyState
        thing="party"
        title={texts.length === 0 ? "Nothing to read" : "Everything is read"}
        action={
          <Button variant="secondary" className="bg-track" onClick={onDone}>
            See the marks
          </Button>
        }
      >
        {texts.length === 0
          ? "This test has no texts, all answers are counted by themselves."
          : "The marks of everybody are complete now."}
      </EmptyState>
    );
  return (
    <Reading
      key={shown.item}
      testId={testId}
      results={results}
      question={shown}
      onRead={() => {
        setAt(at + 1);
        onChanged();
      }}
    />
  );
}
