import { useEffect, useState } from "react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { Panel } from "@tutly/ui/panel";
import { Rows } from "@tutly/ui/row";
import { toast } from "@tutly/ui/toast";

import type { CourseOutcomes, Question } from "./count";
import { placeOf, withoutOutcome } from "./count";

/** One tap each. A row stays until the page is left, to change it again. */
export function WithoutOutcome({
  courseId,
  course: { outcomes, questions },
}: {
  courseId: string;
  course: CourseOutcomes;
}) {
  const [open] = useState(() => withoutOutcome(questions));
  const utils = api.useUtils();
  useEffect(() => () => void utils.outcomes.invalidate(), [utils]);
  if (open.length === 0) {
    return (
      <EmptyPage thing="party" title="Every question has an outcome">
        New ones show up here with the next test.
      </EmptyPage>
    );
  }
  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div>
        <p className="text-muted-foreground mb-1.5">
          Tap the outcome that a question belongs to. It counts at once.
        </p>
        <Rows>
          {open.map((question) => (
            <Choice
              key={question.id}
              courseId={courseId}
              question={question}
              outcomes={outcomes}
            />
          ))}
        </Rows>
      </div>
      <Panel title="Outcomes" className="lg:sticky lg:top-4">
        <ol className="grid gap-2.5 text-[0.90625rem]">
          {outcomes.map(({ number, text }) => (
            <li key={number} className="flex gap-3">
              <b className="w-5 shrink-0 font-semibold">{number}</b>
              <span className="text-muted-foreground">{text}</span>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

function Choice({
  courseId,
  question,
  outcomes,
}: {
  courseId: string;
  question: Question;
  outcomes: CourseOutcomes["outcomes"];
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  const set = api.outcomes.setOutcome.useMutation({
    // One after the other, so that the last tap is the one that stays.
    scope: { id: `outcome-${question.id}` },
  });
  const choose = (outcome: number | null) => {
    const before = chosen;
    setChosen(outcome);
    set.mutate(
      { courseId, questionId: question.id, outcome },
      {
        onError: (error) => {
          setChosen(before);
          toast.failed("save the outcome", error);
        },
      },
    );
  };
  return (
    <li className="flex gap-x-5 gap-y-3 py-3.25 max-md:flex-col md:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-item">{question.text}</p>
        <p className="text-muted-foreground text-small">{placeOf(question)}</p>
      </div>
      <div
        role="group"
        aria-label={`Outcome of: ${question.text}`}
        className="flex flex-wrap gap-1.5 md:max-w-72 md:justify-end"
      >
        {outcomes.map(({ number, text }) => {
          const isChosen = number === chosen;
          return (
            <Button
              key={number}
              variant={isChosen ? "default" : "secondary"}
              aria-pressed={isChosen}
              aria-label={`${number}, ${text}`}
              title={text}
              onClick={() => choose(isChosen ? null : number)}
              className="h-9 min-w-10 rounded-xl px-2 max-md:h-11 max-md:min-w-13"
            >
              {number}
            </Button>
          );
        })}
      </div>
    </li>
  );
}
