"use client";

import { Check, Circle, X } from "lucide-react";

import { api } from "@/trpc/react";
import { useCelebration } from "@tutly/ui/celebrate";
import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";

const SHOWN = 12;
const RUNNING = new Set(["QUEUED", "RUNNING"]);

export interface TestLine {
  title: string;
  /** Empty before the first run. */
  passed?: boolean;
}

/** "/App.test.js > Cart > adds an item" reads "adds an item". */
const shortTitle = (title: string) => title.split(" > ").at(-1)!.trim();

export function TestList({
  tests,
  className,
}: {
  tests: readonly TestLine[];
  className?: string;
}) {
  return (
    <ul className={className}>
      {tests.slice(0, SHOWN).map(({ title, passed }, index) => {
        const Icon = passed === undefined ? Circle : passed ? Check : X;
        return (
          <li
            key={index}
            className={cn(
              "flex items-start gap-2.5 py-1.25 text-[0.90625rem]",
              passed !== true && "text-muted-foreground",
            )}
          >
            <Icon
              aria-label={
                passed === undefined ? undefined : passed ? "Passes" : "Fails"
              }
              aria-hidden={passed === undefined}
              className={cn(
                "mt-0.75 size-4 shrink-0",
                passed && "text-success",
                passed === undefined && "scale-50 fill-current",
              )}
            />
            <span className="min-w-0 break-words first-letter:uppercase">
              {shortTitle(title)}
            </span>
          </li>
        );
      })}
      {tests.length > SHOWN && (
        <li className="text-muted-foreground py-1.25 pl-6.5 text-[0.90625rem]">
          And {tests.length - SHOWN} more
        </li>
      )}
    </ul>
  );
}

/** The last run of a hand-in, only with what its student may see. */
export function TestResults({ submissionId }: { submissionId: string }) {
  const { data } = api.testRuns.getForSubmission.useQuery(
    { submissionId, limit: 1 },
    {
      refetchInterval: ({ state }) =>
        RUNNING.has(state.data?.[0]?.status ?? "") ? 3000 : false,
      refetchOnWindowFocus: false,
    },
  );
  const [run] = data ?? [];
  const isDone = run && !RUNNING.has(run.status);
  const allPass =
    run && run.visibleTotal > 0 && run.visiblePassed === run.visibleTotal;
  const tick = useCelebration<HTMLSpanElement>(
    "passed",
    run && Boolean(isDone && allPass),
  );
  if (!run) return null;
  const { results = [] } = (run.outputSummary ?? {}) as {
    results?: TestLine[];
  };
  const { visiblePassed, visibleTotal, errorMessage } = run;
  if (isDone && visibleTotal === 0 && !errorMessage) return null;
  return (
    <Section
      title="Tests"
      aside={
        visibleTotal > 0 && (
          <span className="text-muted-foreground text-small flex items-center gap-2 font-medium">
            {isDone && allPass && (
              <span
                ref={tick}
                className="bg-soft text-success relative grid size-5.5 place-items-center rounded-full"
              >
                <Check className="size-3.5" aria-hidden />
              </span>
            )}
            {visiblePassed} of {visibleTotal} pass
          </span>
        )
      }
    >
      {!isDone ? (
        <p role="status" className="text-muted-foreground">
          The tests are running. This page shows the result by itself.
        </p>
      ) : results.length > 0 ? (
        <TestList tests={results} />
      ) : (
        <p className="text-muted-foreground">
          {errorMessage ?? "You see every test after the due date."}
        </p>
      )}
    </Section>
  );
}
