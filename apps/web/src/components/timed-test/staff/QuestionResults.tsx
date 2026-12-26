"use client";

import { useState } from "react";
import { Check, ChevronRight, RotateCcw } from "lucide-react";

import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import { formatMark, marksInWords } from "@tutly/utils/papers";

import type { Changed, ResultQuestion, Results } from "./results";
import { Strip } from "../frame";
import { plainText } from "../question-text";
import { OptionText, QuestionBody } from "../QuestionText";
import { KIND_WORDS } from "../setup/test-form";
import { changeWords } from "./results";

const LETTERS = "ABCDEFGHIJ";
const NOTES = {
  HARD: "Hard for this class",
  CHECK_ANSWER: "Check the answer",
};
const FIRST = 10;

function Bar({
  value,
  of,
  isStrong = true,
}: {
  value: number;
  of: number;
  isStrong?: boolean;
}) {
  return (
    <span
      aria-hidden
      className="bg-track block h-1 overflow-hidden rounded-full"
    >
      <span
        className={cn(
          "block h-full rounded-full",
          isStrong ? "bg-foreground" : "bg-foreground/40",
        )}
        style={{ width: `${of > 0 ? (value / of) * 100 : 0}%` }}
      />
    </span>
  );
}

/** How every question went. Those with a note come first. */
export function QuestionTable({
  results: { questions },
  onOpen,
}: {
  results: Results;
  onOpen: (item: string) => void;
}) {
  const [isAll, setIsAll] = useState(false);
  const noted = questions.filter(({ note }) => note !== null);
  const ordered = isAll
    ? questions
    : [...noted, ...questions.filter(({ note }) => note === null)].slice(
        0,
        Math.max(FIRST, noted.length),
      );
  const columns =
    "grid grid-cols-[2rem_minmax(0,1fr)_1.25rem] items-center gap-x-3.5 gap-y-2 md:grid-cols-[2rem_minmax(0,1fr)_8rem_3rem_1.25rem]";
  return (
    <>
      <div
        aria-hidden
        className={cn(
          columns,
          "text-muted-foreground pb-1.5 text-[0.84375rem] max-md:hidden",
        )}
      >
        <span className="col-span-2">Question</span>
        <span>Had it right</span>
        <span className="text-right">Empty</span>
      </div>
      <ul className="border-line divide-line divide-y border-t">
        {ordered.map((question) => {
          const { item, number, text, note, right, asked, empty } = question;
          return (
            <li key={item} className={cn(columns, "relative min-h-16 py-3")}>
              <span className="bg-soft text-muted-foreground grid size-8 place-items-center rounded-full text-[0.84375rem] font-semibold">
                {number}
              </span>
              <button
                type="button"
                onClick={() => onOpen(item)}
                className="min-w-0 cursor-pointer text-left after:absolute after:inset-0"
              >
                <span className="text-item line-clamp-2">
                  {plainText(text)}
                </span>
                {note && (
                  <span className="bg-soft mt-1 inline-block rounded-lg px-2.25 py-0.75 text-[0.84375rem] font-medium">
                    {NOTES[note]}
                  </span>
                )}
              </button>
              <span className="text-muted-foreground text-[0.84375rem] max-md:order-4 max-md:col-span-2 max-md:col-start-2">
                <b className="text-foreground text-[0.9375rem] font-semibold">
                  {right}
                </b>{" "}
                of {asked}
                {empty > 0 && (
                  <span className="md:hidden">, {empty} empty</span>
                )}
                <span className="mt-1.25 block">
                  <Bar value={right} of={asked} />
                </span>
              </span>
              <span className="text-muted-foreground text-right text-[0.9375rem] tabular-nums max-md:hidden">
                {empty}
              </span>
              <ChevronRight
                aria-hidden
                className="text-muted-foreground size-4.5 max-md:order-3"
              />
            </li>
          );
        })}
      </ul>
      {ordered.length < questions.length && (
        <Button
          variant="secondary"
          className="mt-4 w-full"
          onClick={() => setIsAll(true)}
        >
          Show all {questions.length}
        </Button>
      )}
    </>
  );
}

export const NotesPanel = () => (
  <Panel title="Two notes">
    <p className="text-muted-foreground text-[0.90625rem] leading-normal">
      “{NOTES.HARD}”: fewer than half had it right. “{NOTES.CHECK_ANSWER}”: most
      of the best students chose something else.
    </p>
  </Panel>
);

/** After a question was corrected among the own questions. */
export function CountAgain({
  testId,
  onDone,
}: {
  testId: string;
  onDone: () => void;
}) {
  const count = api.papers.countAgain.useMutation({
    onError: (error) => toast.failed("count again", error),
  });
  const [changed, setChanged] = useState<Changed | null>(null);
  if (changed && changed.students > 0)
    return (
      <Strip
        icon={<RotateCcw />}
        className="mt-6 mb-0 w-full max-w-none md:mt-6 md:mb-0 md:w-full"
        onClose={() => setChanged(null)}
        action={
          <Button
            size="sm"
            disabled={count.isPending}
            onClick={() =>
              count.mutate(
                { testId, isPreview: false },
                {
                  onSuccess: () => {
                    toast.done("The marks are counted again");
                    setChanged(null);
                    onDone();
                  },
                },
              )
            }
          >
            Count again
          </Button>
        }
      >
        {changeWords(changed)}
      </Strip>
    );
  return (
    <button
      type="button"
      disabled={count.isPending}
      onClick={() =>
        count.mutate(
          { testId, isPreview: true },
          {
            onSuccess: (next) => {
              setChanged(next);
              if (next.students === 0)
                toast.done("Nothing changes, all marks are right");
            },
          },
        )
      }
      className="text-muted-foreground hover:text-foreground text-small mt-5 cursor-pointer text-left font-medium"
    >
      You corrected a question? See what it changes
    </button>
  );
}

/** One question: who chose what, and whether the right answer is right. */
export function OneQuestion({
  testId,
  results,
  question,
  onDone,
}: {
  testId: string;
  results: Results;
  question: ResultQuestion;
  onDone: () => void;
}) {
  const { options, number, part, points, text, kind, item } = question;
  const { asked, empty, right, note } = question;
  const [proposal, setProposal] = useState<{
    right: number[];
    changed: Changed;
  } | null>(null);
  const correct = api.papers.correctAnswer.useMutation({
    onError: (error) => toast.failed("change the answer", error),
  });
  const keep = api.papers.keepAnswer.useMutation({
    onSuccess: () => {
      toast.done("It stays as it is");
      onDone();
    },
    onError: (error) => toast.failed("do this", error),
  });
  const isRight = (place: number) =>
    proposal
      ? proposal.right.includes(place)
      : (options?.[place]?.isRight ?? false);
  const propose = (places: number[]) =>
    correct.mutate(
      { testId, item, right: places, isPreview: true },
      { onSuccess: (changed) => setProposal({ right: places, changed }) },
    );
  const letters = (places: number[]) =>
    places.map((place) => LETTERS[place]).join(" and ");
  const now = options?.flatMap((option, place) =>
    option.isRight ? [place] : [],
  );
  const preferred = options?.findIndex((option) => option.isPreferred) ?? -1;
  const best = Math.ceil(asked / 3);
  const mayChange = options && now && !results.isMentor;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-7.5">
      <div className="min-w-0">
        {proposal && (
          <Strip
            icon={<RotateCcw />}
            className="mt-0 mb-6 w-full max-w-none md:mt-0 md:mb-6 md:w-full"
            action={
              <Button
                size="sm"
                disabled={correct.isPending}
                onClick={() =>
                  correct.mutate(
                    { testId, item, right: proposal.right, isPreview: false },
                    {
                      onSuccess: () => {
                        toast.done("The marks are counted again");
                        setProposal(null);
                        onDone();
                      },
                    },
                  )
                }
              >
                Count again
              </Button>
            }
          >
            <b>
              {letters(proposal.right)}{" "}
              {proposal.right.length === 1 ? "counts" : "count"} as right then.
            </b>{" "}
            {changeWords(proposal.changed)}
          </Strip>
        )}
        <Parts className="text-muted-foreground text-[0.90625rem]">
          {results.parts[part] && <span>{results.parts[part]}</span>}
          {`Question ${number}`}
          {marksInWords(points)}
        </Parts>
        <h1 className="mt-2 mb-5 text-[1.375rem] leading-[1.35] font-semibold tracking-[-0.025em]">
          {plainText(text)}
        </h1>
        <QuestionBody text={text} />
        {options ? (
          <ul className="divide-line divide-y">
            {options.map((option, place) => (
              <li
                key={place}
                className="grid min-h-15.5 grid-cols-[2.125rem_minmax(0,1fr)_2.75rem] items-center gap-4 py-2.5 md:grid-cols-[2.125rem_minmax(0,1fr)_11.25rem_2.75rem]"
              >
                <span
                  className={cn(
                    "grid size-8.5 place-items-center rounded-full text-[0.90625rem] font-semibold",
                    isRight(place)
                      ? "bg-foreground text-background"
                      : "bg-soft text-muted-foreground",
                  )}
                >
                  {LETTERS[place]}
                </span>
                <div className="min-w-0">
                  <div className="font-medium">
                    <OptionText text={option.text} />
                  </div>
                  {isRight(place) ? (
                    <p className="text-muted-foreground text-small flex items-center gap-1.25">
                      <Check aria-hidden className="size-3.75" />
                      Counts as right
                    </p>
                  ) : (
                    option.isPreferred && (
                      <p className="text-muted-foreground text-small">
                        Most of the best students chose this
                      </p>
                    )
                  )}
                </div>
                <span className="max-md:hidden">
                  <Bar
                    value={option.chosen}
                    of={asked}
                    isStrong={isRight(place)}
                  />
                </span>
                <b className="text-right font-semibold tabular-nums">
                  {option.chosen}
                </b>
              </li>
            ))}
            <li className="grid min-h-15.5 grid-cols-[2.125rem_minmax(0,1fr)_2.75rem] items-center gap-4 py-2.5 md:grid-cols-[2.125rem_minmax(0,1fr)_11.25rem_2.75rem]">
              <span />
              <span className="font-medium">Empty</span>
              <span className="max-md:hidden">
                <Bar value={empty} of={asked} isStrong={false} />
              </span>
              <b className="text-right font-semibold tabular-nums">{empty}</b>
            </li>
          </ul>
        ) : (
          <dl className="border-line divide-line mt-4 divide-y border-t">
            {[
              { name: "Had it right", value: `${right} of ${asked}` },
              {
                name: "On average",
                value:
                  question.average === null
                    ? "Nobody was asked"
                    : `${formatMark(question.average * points)} of ${formatMark(points)}`,
              },
              { name: "Empty", value: empty },
              { name: "Kind", value: KIND_WORDS[kind] },
            ].map(({ name, value }) => (
              <div key={name} className="flex justify-between gap-4 py-3">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <aside className="grid gap-4 max-lg:mt-8">
        {proposal ? (
          <Panel title="Before you count again">
            <p className="text-muted-foreground text-[0.90625rem] leading-normal">
              {results.marksShownAt
                ? "The marks are released, so students have seen the old ones."
                : "The marks are not released, so nobody has seen the old ones."}{" "}
              The question itself stays as it is among your questions.
            </p>
            <Button
              variant="secondary"
              className="bg-track mt-4 w-full"
              onClick={() => setProposal(null)}
            >
              Take it back
            </Button>
          </Panel>
        ) : (
          mayChange && (
            <Panel
              title={
                note === "CHECK_ANSWER"
                  ? "Is the right answer wrong?"
                  : "Another right answer"
              }
            >
              <p className="text-muted-foreground text-[0.90625rem] leading-normal">
                {note === "CHECK_ANSWER" && preferred >= 0
                  ? `Most of the ${best} best students chose ${LETTERS[preferred]}. ${letters(now)} ${now.length === 1 ? "counts" : "count"} as right at the moment.`
                  : `${letters(now)} ${now.length === 1 ? "counts" : "count"} as right. You see what changes before it changes.`}
              </p>
              <div className="mt-4 grid gap-2">
                {note === "CHECK_ANSWER" && preferred >= 0 ? (
                  <>
                    <Button
                      disabled={correct.isPending}
                      onClick={() => propose([preferred])}
                    >
                      Make {LETTERS[preferred]} right
                    </Button>
                    <Button
                      variant="secondary"
                      className="bg-track"
                      disabled={correct.isPending}
                      onClick={() =>
                        propose([...now, preferred].sort((a, b) => a - b))
                      }
                    >
                      Count both
                    </Button>
                    <Button
                      variant="secondary"
                      className="bg-track"
                      disabled={keep.isPending}
                      onClick={() => keep.mutate({ testId, item })}
                    >
                      It is right as it is
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {options.map((_, place) =>
                      now.includes(place) && now.length === 1 ? null : (
                        <Button
                          key={place}
                          variant="secondary"
                          size="sm"
                          className="bg-track min-w-12"
                          aria-label={`Make ${LETTERS[place]} right`}
                          disabled={correct.isPending}
                          onClick={() => propose([place])}
                        >
                          {LETTERS[place]}
                        </Button>
                      ),
                    )}
                  </div>
                )}
              </div>
            </Panel>
          )
        )}
        {note === "HARD" && (
          <Panel title={NOTES.HARD}>
            <p className="text-muted-foreground text-[0.90625rem] leading-normal">
              {plural(right, "student")} of {asked} had it right. It may be
              worth a minute in the next class.
            </p>
          </Panel>
        )}
      </aside>
    </div>
  );
}
