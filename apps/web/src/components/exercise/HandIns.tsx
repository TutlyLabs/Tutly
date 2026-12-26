"use client";

import { useState } from "react";

import { capital, dayName, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Row, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { LANGUAGES } from "@tutly/utils/code-run";

import { CODE_TEXT } from "./boxes";
import { compareLines, foldSame } from "./compare-lines";
import { attemptsLeft } from "./ExerciseResult";
import type { OpenedExercise } from "./use-code-run";

export type Attempt = OpenedExercise["attempts"][number];

/** "Today, 4:12 pm" */
export const when = (date: Date) =>
  `${capital(dayName(date))}, ${timeOfDay(date)}`;

export function statusWords({ state, result }: Attempt) {
  if (state === "WAITING") return "Waiting";
  if (state === "CHECKING") return "The tests are running";
  if (state === "NOT_RUN") return "The tests did not run";
  return result ? `${result.passed} of ${result.total} tests` : "Handed in";
}

/** What changed from one hand-in to the next, line by line. */
export function Changes({ from, to }: { from: Attempt; to: Attempt }) {
  const [before, after] = [
    api.exercises.attempt.useQuery({ attemptId: from.id }),
    api.exercises.attempt.useQuery({ attemptId: to.id }),
  ];
  if (before.isError || after.isError)
    return (
      <LoadError
        onRetry={() => {
          void before.refetch();
          void after.refetch();
        }}
      />
    );
  if (!before.data || !after.data)
    return <Skeleton className="h-60 rounded-xl" />;
  if (before.data.language !== after.data.language)
    return (
      <p className="text-muted-foreground">
        Hand-in {from.number} is written in{" "}
        {LANGUAGES[before.data.language].name}, hand-in {to.number} in{" "}
        {LANGUAGES[after.data.language].name}.
      </p>
    );
  const lines = compareLines(before.data.code, after.data.code);
  if (lines.every(({ kind }) => kind === "same"))
    return <p className="text-muted-foreground">Both are the same.</p>;
  return (
    <pre
      className={cn(
        CODE_TEXT,
        "bg-panel overflow-x-auto rounded-xl py-2.5 text-[0.8125rem]",
      )}
    >
      {foldSame(lines).map((line, index) => {
        if (line.kind === "gap")
          return (
            <div
              key={index}
              className="text-muted-foreground my-1 px-3.5 py-1 font-sans"
            >
              {line.count} lines stay the same
            </div>
          );
        const { kind, text } = line;
        return (
          <div
            key={index}
            className={cn(
              "min-w-max px-3.5",
              kind === "gone" && "text-muted-foreground line-through",
              kind === "new" && "bg-track",
            )}
          >
            <span aria-hidden className="mr-3 inline-block w-2 select-none">
              {kind === "gone" ? "−" : kind === "new" ? "+" : ""}
            </span>
            {kind !== "same" && (
              <span className="sr-only">
                {kind === "gone" ? "Taken out: " : "New: "}
              </span>
            )}
            {text || " "}
          </div>
        );
      })}
    </pre>
  );
}

export function HandIns({
  exercise,
  onOpen,
}: {
  exercise: OpenedExercise;
  /** Shows its tests in the result. */
  onOpen: (attemptId: string) => void;
}) {
  const { attempts } = exercise;
  const [compared, setCompared] = useState<string | null>(null);
  if (attempts.length === 0)
    return (
      <p className="text-muted-foreground">
        Nothing handed in yet. {attemptsLeft(exercise)}
      </p>
    );

  const scores = attempts.flatMap(({ result }) => result?.score ?? []);
  const best = Math.max(...scores);
  // Of two equal ones the newest, as the server counts.
  const counts = attempts.find(({ result }) => result?.score === best);
  const chosen = attempts.findIndex(({ id }) => id === compared);
  const later = attempts[chosen];
  const earlier = attempts[chosen + 1];
  return (
    <>
      <Rows>
        {attempts.map((attempt, index) => (
          <Row
            key={attempt.id}
            title={
              <button
                type="button"
                onClick={() => onOpen(attempt.id)}
                className="cursor-pointer text-left font-semibold hover:underline"
              >
                {when(attempt.handedInAt)}
              </button>
            }
            facts={[
              <span key="tests">{statusWords(attempt)}</span>,
              index < attempts.length - 1 && (
                <button
                  key="changes"
                  type="button"
                  aria-expanded={attempt.id === compared}
                  onClick={() =>
                    setCompared((now) =>
                      now === attempt.id ? null : attempt.id,
                    )
                  }
                  className="hover:text-foreground cursor-pointer underline underline-offset-3"
                >
                  What changed
                </button>
              ),
            ]}
          >
            {attempt === counts && attempts.length > 1 && (
              <span className="bg-soft rounded-chip px-2.25 py-0.5 text-[0.8125rem] font-medium">
                Counts
              </span>
            )}
            {attempt.result?.score != null && (
              <p className="text-muted-foreground">
                <b className="text-foreground text-section">
                  {attempt.result.score}
                </b>{" "}
                of {attempt.result.maxScore}
              </p>
            )}
          </Row>
        ))}
      </Rows>
      <p className="text-muted-foreground mt-3.5">{attemptsLeft(exercise)}</p>
      {later && earlier && (
        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="font-semibold">
              From hand-in {earlier.number} to {later.number}
            </h3>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCompared(null)}
            >
              Close
            </Button>
          </div>
          <Changes from={earlier} to={later} />
        </section>
      )}
    </>
  );
}
