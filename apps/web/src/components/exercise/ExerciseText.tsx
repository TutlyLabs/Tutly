"use client";

import { useEffect, useState } from "react";

import ContentPreview from "@/components/ContentPreview";
import { readTables, type NamedTable } from "@/lib/code-runner";
import { capital } from "@/lib/when";
import { LANGUAGES, type Language } from "@tutly/utils/code-run";
import { Parts } from "@tutly/ui/parts";
import { cn } from "@tutly/utils";

import { namedInput, TableView, TextBox, CODE_TEXT } from "./boxes";
import { isRichText, RichText } from "./RichText";
import type { OpenedExercise } from "./use-code-run";
import { limitWords } from "./words";

/** The others stand in the list of tests. */
const MOST_EXAMPLES = 3;

/** The tables of the first example, as a student would draw them. */
function Tables({ setup }: { setup: string }) {
  const [tables, setTables] = useState<NamedTable[] | null | undefined>();
  useEffect(() => {
    let isCurrent = true;
    void readTables(setup).then((read) => isCurrent && setTables(read));
    return () => {
      isCurrent = false;
    };
  }, [setup]);
  if (tables === undefined) return <div className="h-40" />;
  if (tables === null)
    return (
      <pre
        className={`bg-panel my-3 overflow-x-auto rounded-xl p-3.5 ${CODE_TEXT}`}
      >
        {setup}
      </pre>
    );
  return tables.map(({ name, table }) => (
    <section key={name}>
      <h3 className="mt-4.5 mb-1 text-[0.9375rem] font-semibold">{name}</h3>
      <TableView table={table} />
    </section>
  ));
}

export function ExerciseText({
  exercise,
  language,
  intro,
}: {
  exercise: OpenedExercise;
  language: Language;
  /** Above the title, instead of the facts below it. */
  intro?: React.ReactNode;
}) {
  const { kind, examples, signature, difficulty, topics } = exercise;
  const limit = exercise.limits[language];
  const [first] = examples;
  return (
    <article className="leading-[1.6]">
      {intro}
      <h1 className={cn("text-title", intro !== undefined && "mb-2.5")}>
        {exercise.title}
      </h1>
      {intro === undefined && (
        <Parts className="text-muted-foreground mt-0.75 mb-3.5 text-[0.90625rem]">
          {difficulty && capital(difficulty.toLowerCase())}
          {kind === "SQL" && "SQL"}
          {topics.map((topic) => (
            <span key={topic}>{topic}</span>
          ))}
          {kind !== "SQL" && limit && limitWords(limit.timeMs)}
        </Parts>
      )}
      {isRichText(exercise.detailsJson) ? (
        <RichText value={exercise.detailsJson} />
      ) : (
        exercise.details && <ContentPreview content={exercise.details} />
      )}

      {kind === "SQL" && first && <Tables setup={first.input} />}
      {kind !== "SQL" &&
        examples
          .slice(0, MOST_EXAMPLES)
          .map(({ id, input, expected, note }, index) => (
            <section key={id}>
              <h3 className="mt-4.5 mb-1.5 text-[0.9375rem] font-semibold">
                {examples.length === 1 ? "Example" : `Example ${index + 1}`}
              </h3>
              <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2">
                <TextBox
                  title="Input"
                  text={namedInput(input, signature?.params)}
                />
                <TextBox
                  title={signature?.returns === null ? "Afterwards" : "Output"}
                  text={typeof expected === "string" ? expected : ""}
                />
              </div>
              {note && (
                <p className="text-muted-foreground mt-1.5 text-[0.90625rem]">
                  {note}
                </p>
              )}
            </section>
          ))}
      {language !== "sql" && kind === "PROGRAM" && examples.length === 0 && (
        <p className="text-muted-foreground mt-4">
          Read the input and print the answer. {LANGUAGES[language].name} gets
          it on standard input.
        </p>
      )}
    </article>
  );
}
