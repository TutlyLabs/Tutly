import { plural } from "@/lib/plural";
import { EmptyPage } from "@tutly/ui/empty-page";
import { Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { ENOUGH_ANSWERS, isCounted } from "@tutly/utils/papers";

import type { CourseOutcomes } from "./count";
import { countOutcomes, hardestFirst, placeOf } from "./count";

/** The questions behind one number. */
export function OneOutcome({
  course,
  number,
}: {
  course: CourseOutcomes;
  number: number;
}) {
  const row = countOutcomes(course).rows.find((it) => it.number === number);
  if (!row) {
    return (
      <EmptyPage thing="books" title="There is nothing here">
        This outcome was deleted.
      </EmptyPage>
    );
  }
  const { questions, tests, level, percent, counted } = row;
  const next = level === null ? undefined : course.rules.levels[level];
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <header className="flex items-center gap-4">
        <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center self-start rounded-full text-lg font-semibold">
          {number}
        </span>
        <div className="min-w-0">
          <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
            {row.text}
          </h1>
          <p className="text-muted-foreground mt-0.75">
            {plural(questions.length, "question")} in{" "}
            {plural(tests.length, "test")}
          </p>
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <Section title="Questions">
          <Rows>
            {hardestFirst(questions).map((question) => (
              <li
                key={`${question.test.id} ${question.number}`}
                className="flex gap-x-5 gap-y-2.5 py-3 max-md:flex-col md:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-item">{question.text}</p>
                  <p className="text-muted-foreground text-small">
                    {placeOf(question)}
                  </p>
                </div>
                {isCounted(question) ? (
                  <div className="md:w-42 md:shrink-0">
                    <p className="text-muted-foreground mb-1.75 text-[0.84375rem] leading-tight">
                      <b className="text-foreground text-[0.9375rem] font-semibold">
                        {question.reached}
                      </b>{" "}
                      of {question.answered} reached it
                    </p>
                    <Progress
                      value={question.reached}
                      max={question.answered}
                      label={`Reached it: ${question.text}`}
                    />
                  </div>
                ) : (
                  <p className="text-muted-foreground text-small">
                    {plural(question.answered, "answer")}, not counted
                  </p>
                )}
              </li>
            ))}
          </Rows>
        </Section>
        <aside className="max-lg:mt-7 lg:mt-9">
          <Panel
            title={level === null ? "No level yet" : `Level ${level} of 3`}
          >
            {percent === null ? (
              <p className="text-muted-foreground">
                A question is counted from {ENOUGH_ANSWERS} answers.
              </p>
            ) : (
              <>
                <Progress
                  value={percent}
                  max={100}
                  label="Students who reached it"
                  className="mt-3"
                />
                <p className="text-muted-foreground mt-3 text-[0.90625rem]">
                  {percent}%, the average of {plural(counted, "question")}.
                  {next !== undefined &&
                    ` Level ${(level ?? 0) + 1} begins at ${next}%.`}
                </p>
              </>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
