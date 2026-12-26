"use client";

import {
  ArrowRight,
  Check,
  CircleDashed,
  Lightbulb,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@tutly/ui/button";
import { celebrate } from "@tutly/ui/celebrate";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { CODE_TEXT, TextBox } from "./boxes";
import { crashWords, marksOf, ownFile } from "./explain";
import { BOX, Says, TestDetails } from "./TestDetails";
import type { OpenedExercise, Run } from "./use-code-run";
import type { HandIn, useHandIn } from "./use-hand-in";
import {
  inSentence,
  OUTCOMES,
  passWords,
  secondsWords,
  waitWords,
} from "./words";

type Side = "tests" | "own";

function Head({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-2.5 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-0.5">
      <h2 className="text-section" role="status">
        {title}
      </h2>
      {aside && (
        <span className="text-muted-foreground text-small">{aside}</span>
      )}
      {children}
    </header>
  );
}

/** Moves only while something runs, and says so by its words as well. */
const Working = () => (
  <span className="bg-track block h-1.25 overflow-hidden rounded-full">
    <span className="bg-foreground motion-safe:animate-working block h-full w-1/4 rounded-full" />
  </span>
);

/** Every result has its moment once, also when its tab opens again. */
const celebrated = new WeakSet<object>();

function Good({
  title,
  children,
  of,
  action,
}: {
  title: string;
  children: React.ReactNode;
  /** What passed just now. Left out for something older. */
  of?: object;
  action?: React.ReactNode;
}) {
  const tick = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!of || celebrated.has(of)) return;
    celebrated.add(of);
    celebrate("passed", tick.current);
  }, [of]);
  return (
    <div className="flex flex-wrap items-center gap-4 px-1 py-4.5">
      <span
        ref={tick}
        className="bg-success text-background grid size-12 shrink-0 place-items-center rounded-full"
      >
        <Check className="size-5.5" />
      </span>
      <div className="min-w-0 flex-1">
        <Says title={title}>{children}</Says>
      </div>
      {action}
    </div>
  );
}

interface TestTab {
  id: string;
  label: string;
  isPassed: boolean | null;
}

const TestIcon = ({ isPassed }: { isPassed: boolean | null }) =>
  isPassed === null ? (
    <CircleDashed className="size-4" />
  ) : isPassed ? (
    <Check className="text-success size-4" aria-label="passes" />
  ) : (
    <X className="size-4" aria-label="does not pass" />
  );

/** Down the side for a few tests, in lines of small ones for many. */
export function TestTabs({
  tests,
  value,
  onChange,
  isSmall,
}: {
  tests: TestTab[];
  value: string;
  onChange: (id: string) => void;
  isSmall: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label="Tests"
      className={cn(
        "flex gap-1.5",
        isSmall
          ? "flex-wrap"
          : "max-md:overflow-x-auto md:-ml-2.5 md:flex-col md:gap-0.75",
      )}
    >
      {tests.map(({ id, label, isPassed }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === value}
          onClick={() => onChange(id)}
          className={cn(
            "text-muted-foreground flex cursor-pointer items-center gap-2 font-medium transition-colors duration-150",
            isSmall
              ? "bg-soft md:bg-background h-9 gap-1.5 rounded-full pr-3.25 pl-2.5"
              : "max-md:bg-soft h-9.5 rounded-[0.6875rem] pr-3 pl-2.5 max-md:flex-1 max-md:justify-center max-md:whitespace-nowrap",
            id === value &&
              (isSmall
                ? "bg-primary text-primary-foreground md:bg-primary [&_svg]:text-current"
                : "max-md:bg-primary max-md:text-primary-foreground md:bg-track md:text-foreground max-md:[&_svg]:text-current"),
          )}
        >
          <TestIcon isPassed={isPassed} />
          {label}
        </button>
      ))}
    </div>
  );
}

const FEW = 5;

/** The tests of a run: the first one that fails opens by itself. */
function Tests({
  exercise,
  run,
}: {
  exercise: OpenedExercise;
  run: Extract<Run, { state: "done" }> | null;
}) {
  const { examples } = exercise;
  const byId = new Map(
    run?.result.results.map((result) => [result.id, result]),
  );
  const failed = examples.find(({ id }) => {
    const outcome = byId.get(id)?.outcome;
    return outcome && outcome !== "PASSED" && outcome !== "RAN";
  });
  /** `null` while it has not run, or when nothing was compared. */
  const isPassed = (id: string) => {
    const outcome = byId.get(id)?.outcome;
    return outcome && outcome !== "RAN" ? outcome === "PASSED" : null;
  };
  const [chosen, setChosen] = useState((failed ?? examples[0])?.id);
  const example = examples.find(({ id }) => id === chosen);
  if (!example) return null;
  const isSmall = examples.length > FEW;
  const isAlone = examples.length === 1;
  return (
    <div
      className={cn(
        "grid gap-3.5",
        !isSmall &&
          !isAlone &&
          "md:grid-cols-[8.25rem_minmax(0,1fr)] md:gap-4.5",
      )}
    >
      {!isAlone && (
        <TestTabs
          isSmall={isSmall}
          value={example.id}
          onChange={setChosen}
          tests={examples.map(({ id }, index) => ({
            id,
            label: isSmall ? String(index + 1) : `Test ${index + 1}`,
            isPassed: isPassed(id),
          }))}
        />
      )}
      <TestDetails
        exercise={exercise}
        example={example}
        result={byId.get(example.id)}
        language={run?.language ?? exercise.languages[0]!}
      />
    </div>
  );
}

export function NotStarted({
  exercise,
  run,
}: {
  exercise: Pick<OpenedExercise, "kind">;
  run: Pick<Extract<Run, { state: "done" }>, "result" | "language">;
}) {
  const { result, language } = run;
  const [first] = marksOf(language, ownFile(exercise.kind, language), result);
  return (
    <div className="grid content-start gap-3">
      {first && (
        <Says title={`Line ${first.line}: ${inSentence(first.short)}`}>
          {first.more}
        </Says>
      )}
      {result.compile?.output && (
        <pre
          className={cn(
            CODE_TEXT,
            "bg-panel md:bg-background text-muted-foreground max-h-64 overflow-auto rounded-xl px-3.5 py-2.75 text-[0.8125rem] whitespace-pre-wrap",
          )}
        >
          {result.compile.output}
        </pre>
      )}
    </div>
  );
}

export const didNotStart = (tests: { outcome: string }[]) =>
  tests.every(({ outcome }) => outcome === "NOT_RUN");

function HandedIn({
  exercise,
  attempt,
  isFresh,
  onNext,
}: {
  exercise: OpenedExercise;
  attempt: HandIn;
  isFresh: boolean;
  onNext?: () => void;
}) {
  const tests = attempt.tests ?? [];
  const failed = tests.find(({ outcome }) => outcome !== "PASSED");
  const [chosen, setChosen] = useState((failed ?? tests[0])?.id);
  const { result, language } = attempt;

  if (attempt.state === "NOT_RUN")
    return (
      <>
        <Head title="The tests did not run" />
        <Says title="Your hand-in is kept">
          Something on our side did not work. Hand it in once more, it does not
          cost you an attempt.
        </Says>
      </>
    );
  if (!result)
    return (
      <>
        <Head title="Handed in" />
        <Says title="Your code is handed in">
          The result comes later. Until then you can change it and hand it in
          again.
        </Says>
      </>
    );

  const { passed, total, score, maxScore } = result;
  const best = Math.max(
    ...exercise.attempts.flatMap((other) => other.result?.score ?? []),
    0,
  );
  const points =
    score === null
      ? undefined
      : `${score} of ${maxScore} points${
          exercise.attempts.length > 1 && score >= best && score < maxScore!
            ? ", the best so far"
            : ""
        }`;
  if (attempt.compile && didNotStart(tests))
    return (
      <>
        <Head title="It does not start yet" aside={points} />
        <NotStarted
          exercise={exercise}
          run={{
            language,
            result: {
              status: "DID_NOT_COMPILE",
              compile: attempt.compile,
              results: [],
            },
          }}
        />
      </>
    );
  if (passed === total)
    return (
      <>
        <Head title={passWords(passed, total)} aside={points} />
        <Good
          of={isFresh ? attempt : undefined}
          title={score === null ? "Handed in" : "Solved"}
          action={
            onNext && (
              <Button onClick={onNext} className="max-md:h-11.5 max-md:w-full">
                Next exercise <ArrowRight />
              </Button>
            )
          }
        >
          {score === null
            ? "The result comes later."
            : attempt.number === 1
              ? "With the first hand-in."
              : `With hand-in ${attempt.number}.`}
        </Good>
      </>
    );

  const test = tests.find(({ id }) => id === chosen);
  const example = exercise.examples.find(({ id }) => id === chosen);
  return (
    <>
      <Head title={passWords(passed, total)} aside={points} />
      <div className="grid gap-3.5">
        <TestTabs
          isSmall
          value={chosen ?? ""}
          onChange={setChosen}
          tests={tests.map(({ id, number, outcome }) => ({
            id,
            label: String(number),
            isPassed: outcome === "PASSED",
          }))}
        />
        {test && (test.isHidden || !example) ? (
          <>
            <Says title={`Test ${test.number} ${OUTCOMES[test.outcome]}`}>
              {total - passed === 1 && test.outcome !== "PASSED"
                ? "Its input is hidden, the other tests pass."
                : "Its input is hidden."}
            </Says>
            {test.hint && (
              <p className="bg-panel md:bg-background flex gap-3 rounded-[0.875rem] px-4 py-3 leading-[1.45]">
                <Lightbulb className="text-muted-foreground mt-0.5 size-4.5 shrink-0" />
                <span>
                  <b className="block font-semibold">Hint</b>
                  {test.hint}
                </span>
              </p>
            )}
          </>
        ) : (
          test &&
          example && (
            <TestDetails
              exercise={exercise}
              example={example}
              result={{ outcome: test.outcome, ...test.details }}
              language={language}
            />
          )
        )}
      </div>
    </>
  );
}

function OwnInput({
  value,
  onChange,
  run,
  params,
}: {
  value: string;
  onChange: (value: string) => void;
  run: Run;
  params?: { name: string }[];
}) {
  const result =
    run.state === "done" && run.isOwn ? run.result.results[0] : undefined;
  return (
    <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2">
      <label className="bg-panel md:bg-background focus-within:outline-foreground flex min-h-40 min-w-0 flex-col rounded-xl px-3.5 pt-2.25 pb-2.75 outline-2 -outline-offset-2 outline-transparent">
        <span className="text-muted-foreground mb-0.5 text-[0.8125rem]">
          {params ? "Input, one value on each line" : "Input"}
        </span>
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          className={cn(
            CODE_TEXT,
            "w-full flex-1 resize-none bg-transparent outline-none max-md:text-base",
          )}
        />
      </label>
      {result && result.outcome !== "RAN" ? (
        <TextBox
          title={`It ${OUTCOMES[result.outcome]}`}
          text={
            result.outcome === "CRASHED" && run.state === "done"
              ? [result.stdout, crashWords(run.language, result)]
                  .filter(Boolean)
                  .join("\n")
              : (result.stdout ?? "")
          }
          className={BOX}
        />
      ) : (
        <TextBox
          title="Your output"
          text={[result?.printed, result?.stdout].filter(Boolean).join("")}
          className={BOX}
        />
      )}
    </div>
  );
}

export function ExerciseResult({
  exercise,
  inTest,
  run,
  handIn,
  isHandIn,
  side,
  onSide,
  ownInput,
  onOwnInput,
  onAgain,
  onNext,
}: {
  exercise: OpenedExercise;
  /** The name of the test. What is saved at its end counts, nobody hands in. */
  inTest: string | null;
  run: Run;
  handIn: Pick<
    ReturnType<typeof useHandIn>,
    "attempt" | "isWaiting" | "isFresh" | "problem"
  >;
  /** The last thing that was done was handing in. */
  isHandIn: boolean;
  side: Side;
  onSide: (side: Side) => void;
  ownInput: string;
  onOwnInput: (value: string) => void;
  onAgain: () => void;
  onNext?: () => void;
}) {
  if (isHandIn) {
    if (handIn.problem)
      return (
        <>
          <Head title="Not handed in" />
          <Says title={handIn.problem} />
        </>
      );
    const { attempt } = handIn;
    if (!attempt || handIn.isWaiting)
      return (
        <>
          <Head
            title={
              attempt?.state === "CHECKING"
                ? "The tests are running"
                : waitWords(attempt?.ahead ?? null)
            }
          />
          <div className="grid gap-3">
            <Says title="Handed in">
              You can go on writing, this hand-in keeps the code as it was.
            </Says>
            <Working />
          </div>
        </>
      );
    return (
      <HandedIn
        key={`${attempt.id}:${attempt.state}`}
        exercise={exercise}
        attempt={attempt}
        isFresh={handIn.isFresh}
        onNext={onNext}
      />
    );
  }

  const isOwn = side === "own";
  const total = exercise.examples.length;
  const tabs = exercise.kind !== "SQL" && total > 0 && (
    <TabRow
      quiet
      label="What to run"
      value={side}
      onChange={onSide}
      tabs={[
        { name: "tests", label: "Tests" },
        { name: "own", label: "Own input" },
      ]}
      className="md:[&_[data-state=active]]:bg-track max-md:mt-2 max-md:w-full md:-mr-1.5 md:ml-auto"
    />
  );

  if (run.state === "waiting")
    return (
      <>
        <Head title={run.ahead === null ? "Running" : waitWords(run.ahead)}>
          {tabs}
        </Head>
        <div className="grid gap-3">
          <Says title="Your code runs in a moment">
            You can go on writing, this run keeps the code as it was.
          </Says>
          <Working />
        </div>
      </>
    );
  if (run.state === "failed" && run.isOwn === isOwn)
    return (
      <>
        <Head title="It did not run">{tabs}</Head>
        {isOwn && exercise.kind !== "SQL" ? (
          <div className="grid gap-3">
            <Says title={run.message} />
            <OwnInput
              value={ownInput}
              onChange={onOwnInput}
              run={run}
              params={exercise.signature?.params}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <Says title={run.message} />
            <Button variant="secondary" size="sm" onClick={onAgain}>
              <RotateCcw /> Try again
            </Button>
          </div>
        )}
      </>
    );

  const done = run.state === "done" && run.isOwn === isOwn ? run : null;
  if (done && done.result.status === "DID_NOT_COMPILE")
    return (
      <>
        <Head title="It does not start yet">{tabs}</Head>
        <NotStarted exercise={exercise} run={done} />
      </>
    );
  const slowest = Math.max(
    ...(done?.result.results.map(({ timeMs }) => timeMs ?? 0) ?? [0]),
  );
  const isStopped = done?.result.results.some(
    ({ outcome }) => outcome === "TOO_SLOW",
  );
  const time = !done
    ? undefined
    : isStopped
      ? "one was stopped"
      : secondsWords(slowest);

  const hidden = `They run when ${inTest ? `${inTest} ends` : "you hand in"}.`;
  if (exercise.kind === "SQL" && total === 0) {
    const result = done?.result.results[0];
    return (
      <>
        <Head
          title={
            !result
              ? "All tests are hidden"
              : `It ${result.outcome === "RAN" ? "ran" : OUTCOMES[result.outcome]}`
          }
          aside={time}
        />
        <TestDetails
          exercise={exercise}
          example={{ id: "own", input: "", expected: undefined }}
          result={result}
          language="sql"
        />
        <p className="text-muted-foreground mt-3">
          The tables are empty here, because all tests are hidden. {hidden}
        </p>
      </>
    );
  }
  if (isOwn)
    return (
      <>
        <Head title={done ? "It ran" : "Your own input"} aside={time}>
          {tabs}
        </Head>
        <OwnInput
          value={ownInput}
          onChange={onOwnInput}
          run={run}
          params={exercise.signature?.params}
        />
        {total === 0 && exercise.hiddenTests > 0 && (
          <p className="text-muted-foreground mt-3">
            All tests are hidden. {hidden}
          </p>
        )}
      </>
    );

  const later = `${exercise.hiddenTests} more ${exercise.hiddenTests === 1 ? "test runs" : "tests run"}`;
  if (done && exercise.results === "none") {
    const at = done.result.results.findIndex(
      ({ outcome }) => outcome !== "RAN",
    );
    const stopped = done.result.results[at];
    return (
      <>
        <Head
          title={
            stopped
              ? total === 1
                ? `It ${OUTCOMES[stopped.outcome]}`
                : `Test ${at + 1} ${OUTCOMES[stopped.outcome]}`
              : "It ran"
          }
          aside={`How many pass is shown after ${inTest ?? "the test"}.`}
        >
          {tabs}
        </Head>
        <Tests key={at} exercise={exercise} run={done} />
      </>
    );
  }
  const passed =
    done?.result.results.filter(({ outcome }) => outcome === "PASSED").length ??
    0;
  if (done && passed === total)
    return (
      <>
        <Head title={passWords(passed, total)} aside={time}>
          {tabs}
        </Head>
        <Good
          of={done.result}
          title={inTest ? "These tests pass" : "Ready to hand in"}
        >
          {exercise.hiddenTests > 0 &&
            `${later} ${inTest ? `when ${inTest} ends` : "then"}. `}
          {inTest
            ? "What stands in the editor at the end counts."
            : exercise.maxAttempts === null
              ? "You can hand in as often as you like."
              : attemptsLeft(exercise)}
        </Good>
      </>
    );
  return (
    <>
      <Head
        title={
          done
            ? passWords(passed, total)
            : `${total} ${total === 1 ? "test" : "tests"} to try`
        }
        aside={time}
      >
        {tabs}
      </Head>
      <Tests
        key={
          done ? JSON.stringify(done.result.results.map((r) => r.outcome)) : ""
        }
        exercise={exercise}
        run={done}
      />
    </>
  );
}

export function attemptsLeft({ maxAttempts, attempts }: OpenedExercise) {
  if (maxAttempts === null)
    return "The best one counts. You can hand in as often as you like.";
  const left = maxAttempts - attempts.length;
  if (maxAttempts === 1 && left === 1) return "You can hand this in once.";
  if (left <= 0) return "You have used all your hand-ins.";
  return `You can hand it in ${left} more ${left === 1 ? "time" : "times"}.`;
}
