import type { Language, TestResult } from "@tutly/utils/code-run";
import { cn } from "@tutly/utils";

import { namedInput, TableView, TextBox } from "./boxes";
import { crashWords } from "./explain";
import type { OpenedExercise } from "./use-code-run";
import { limitWords, nearMiss, tableDifference } from "./words";

export type Example = OpenedExercise["examples"][number];

export function Says({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="text-muted-foreground leading-[1.45]">
      <p className="text-foreground text-base font-semibold">{title}</p>
      {children}
    </div>
  );
}

/** White on the panel of a desktop, grey on the white page of a phone. */
export const BOX = "md:bg-background md:min-h-30.5";
const LOW_BOX = "md:bg-background";

function Printed({ result }: { result: Partial<TestResult> }) {
  if (!result.printed) return null;
  return (
    <TextBox title="Printed on the way" text={result.printed} className={BOX} />
  );
}

/** One test that may be seen, with everything that helps to put it right. */
export function TestDetails({
  exercise,
  example,
  result,
  language,
}: {
  exercise: OpenedExercise;
  example: Example;
  result?: Partial<TestResult>;
  language: Language;
}) {
  const { expected } = example;
  const inputBox = (className: string) => (
    <TextBox
      title="Input"
      text={namedInput(example.input, exercise.signature?.params)}
      className={className}
    />
  );
  const input = typeof expected === "string" && inputBox(LOW_BOX);
  const seconds = limitWords(exercise.limits[language]?.timeMs ?? 2000);

  switch (result?.outcome) {
    case "TOO_SLOW":
      return (
        <div className="grid content-start gap-3">
          <Says title="Too slow">
            It was stopped after {seconds}. Is there a loop that never ends?
          </Says>
          {input}
          <Printed result={result} />
        </div>
      );
    case "TOO_MUCH_MEMORY":
      return (
        <div className="grid content-start gap-3">
          <Says title="Too much memory">
            It needs more than {exercise.limits[language]?.memoryMb} MB. Does a
            list grow without an end?
          </Says>
          {input}
        </div>
      );
    case "TOO_MUCH_OUTPUT":
      return (
        <div className="grid content-start gap-3">
          <Says title="It prints too much">
            It was stopped. Is there a loop that never ends?
          </Says>
          {input}
        </div>
      );
    case "CRASHED":
      return (
        <div className="grid content-start gap-3">
          <Says
            title={
              result.place ? `Crashed on line ${result.place.line}` : "Crashed"
            }
          >
            {crashWords(language, result as TestResult)}
          </Says>
          {input}
          {result.stderr && (
            <TextBox
              title="What it said"
              text={result.stderr}
              className={LOW_BOX}
            />
          )}
          <Printed result={result} />
        </div>
      );
    case "NOT_RUN":
      return (
        <Says title="Did not run">
          The tests before were too slow, so this one was left out.
        </Says>
      );
  }

  if (typeof expected !== "string") {
    if (!result?.table)
      return (
        <div className={cn("bg-panel rounded-xl p-3.5", BOX)}>
          <p className="text-muted-foreground mb-1 text-[0.8125rem]">
            Expected
          </p>
          <TableView table={expected} />
        </div>
      );
    const { words, marked } = tableDifference(result.table, expected);
    const isRight = result.outcome === "PASSED";
    return (
      <div>
        {!isRight && <Says title={words} />}
        <div className={cn("grid gap-2 md:grid-cols-2", !isRight && "mt-2.5")}>
          {(["expected", "answer"] as const).map((side) => (
            <div
              key={side}
              className="bg-panel md:bg-background min-w-0 rounded-xl px-3.5 pt-2.25 pb-3"
            >
              <p className="text-muted-foreground mb-0.5 text-[0.8125rem]">
                {side === "expected" ? "Expected" : "Yours"}
              </p>
              <TableView
                isWide
                table={side === "expected" ? expected : result.table!}
                marked={isRight ? undefined : marked[side]}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const answer = result?.stdout;
  const near =
    result?.outcome === "WRONG_OUTPUT"
      ? nearMiss(answer ?? "", expected)
      : null;
  return (
    <div className="grid content-start gap-2.5">
      {near && <Says title={near} />}
      <div
        className={cn(
          "grid gap-2",
          answer === undefined
            ? "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
            : "grid-cols-2 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] [&>:first-child]:max-md:col-span-2",
        )}
      >
        {inputBox(BOX)}
        <TextBox
          title="Expected"
          text={expected}
          mark={result?.difference?.expected}
          className={BOX}
        />
        {answer !== undefined && (
          <TextBox
            title="Yours"
            text={answer}
            mark={result?.difference?.answer}
            className={BOX}
          />
        )}
      </div>
      {result && <Printed result={result} />}
    </div>
  );
}
