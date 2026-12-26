import type { Language, TestResult } from "@tutly/utils/code-run";
import { cn } from "@tutly/utils";

import { namedInput, TableView, TextBox } from "./boxes";
import { crashWords } from "./explain";
import { TwoTables } from "./TwoTables";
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
  answerTitle = "Yours",
}: {
  exercise: Pick<OpenedExercise, "signature" | "limits">;
  example: Pick<Example, "id" | "input" | "expected">;
  result?: Partial<TestResult>;
  language: Language;
  answerTitle?: string;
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
    case "CRASHED": {
      // A query does not crash, it only has a mistake.
      const what = language === "sql" ? "A mistake" : "Crashed";
      const line = result.place?.line;
      return (
        <div className="grid content-start gap-3">
          <Says title={line ? `${what} on line ${line}` : what}>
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
    }
    // Nothing was compared, so nothing is said about right or wrong.
    case "RAN":
      return result.table ? (
        <div className="bg-panel md:bg-background min-w-0 rounded-xl px-3.5 pt-2.25 pb-3">
          <p className="text-muted-foreground mb-0.5 text-[0.8125rem]">
            Your rows
          </p>
          <TableView
            isWide
            ground="bg-panel md:bg-background"
            table={result.table}
          />
        </div>
      ) : (
        <div className="grid content-start gap-2.5">
          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2">
            {inputBox(BOX)}
            <TextBox
              title="Your output"
              text={result.stdout ?? ""}
              className={BOX}
            />
          </div>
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

  // Not sent in a test that keeps its results for later.
  if (expected === undefined)
    return <Says title="Press Run to see your rows." />;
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
        <TwoTables
          key={example.id}
          className={cn(!isRight && "mt-2.5")}
          tables={[
            {
              title: "Expected",
              table: expected,
              marked: isRight ? undefined : marked.expected,
            },
            {
              title: answerTitle,
              table: result.table,
              marked: isRight ? undefined : marked.answer,
            },
          ]}
        />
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
            title={answerTitle}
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
