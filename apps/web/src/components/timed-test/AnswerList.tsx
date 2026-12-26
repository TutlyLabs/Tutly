"use client";

import { useState } from "react";
import { Check, Code, Hourglass, X } from "lucide-react";

import type { Given, Mark } from "@tutly/utils/papers";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";
import { formatMark } from "@tutly/utils/papers";

import type { ShownQuestion } from "./AnswerFields";
import type { RightAnswer } from "./answer-text";
import { answerLines } from "./answer-text";
import { plainText } from "./question-text";
import { OptionText, QuestionBody } from "./QuestionText";

export interface AnsweredQuestion extends ShownQuestion {
  given: Given | null;
  mark: Mark;
  rightAnswer: RightAnswer | null;
  explanation: string | null;
  note: string | null;
}

interface Teacher {
  id: string;
  name: string;
  image: string | null;
}

function AnswerText({
  question,
  given,
}: {
  question: AnsweredQuestion;
  given: RightAnswer | null;
}) {
  const lines = answerLines(question, given);
  if (!lines)
    return <span className="text-muted-foreground font-normal">Empty</span>;
  if (question.kind === "OUTPUT")
    return (
      <pre className="overflow-x-auto font-mono text-[0.9375rem] [font-variant-ligatures:none]">
        {lines[0]}
      </pre>
    );
  if (question.kind === "TEXT")
    return <p className="break-words whitespace-pre-line">{lines[0]}</p>;
  return lines.map((line) => <OptionText key={line} text={line} />);
}

export const marksWords = ({ mark, points }: AnsweredQuestion) =>
  mark === null
    ? `of ${formatMark(points)}`
    : `${formatMark(mark)} of ${formatMark(points)}`;

/** One question with "You", "Right" and why. */
export function AnswerRow({
  question,
  teacher,
  who = "You",
  marks,
  onOpenCode,
}: {
  question: AnsweredQuestion;
  teacher: Teacher;
  who?: string;
  /** In place of the marks, for somebody who may change them. */
  marks?: (question: AnsweredQuestion) => React.ReactNode;
  onOpenCode?: (exerciseId: string) => void;
}) {
  const { mark, points, kind, number, note, explanation, exerciseId } =
    question;
  const isRight = mark !== null && mark >= points;
  const rows = [
    { name: who, given: question.given },
    // Whoever has it right has read it already.
    ...(!isRight && question.rightAnswer !== null
      ? [{ name: "Right", given: question.rightAnswer }]
      : []),
  ];
  return (
    <li className="flex gap-3 py-5 md:gap-4">
      <span
        className={cn(
          "bg-soft text-muted-foreground grid size-8.5 shrink-0 place-items-center rounded-full",
          isRight && "text-success",
        )}
      >
        {isRight ? (
          <Check className="size-4" aria-label="Right" />
        ) : mark === null ? (
          <Hourglass className="size-4" aria-label="Not read yet" />
        ) : (
          <X className="size-4" aria-label="Not right" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-5 pt-1.25">
          <h3 className="text-item min-w-0">
            {number}. {plainText(question.text)}
          </h3>
          {marks ? (
            marks(question)
          ) : (
            <span className="text-muted-foreground shrink-0 text-[0.90625rem]">
              {marksWords(question)}
            </span>
          )}
        </div>
        <QuestionBody text={question.text} />
        {kind === "EXERCISE" ? (
          exerciseId &&
          onOpenCode && (
            <Button
              size="sm"
              variant="secondary"
              className="mt-2.5"
              onClick={() => onOpenCode(exerciseId)}
            >
              <Code />
              Open the code
            </Button>
          )
        ) : (
          <dl className="mt-2">
            {rows.map(({ name, given }) => (
              <div
                key={name}
                className="grid grid-cols-[4rem_minmax(0,1fr)] py-0.5"
              >
                <dt className="text-muted-foreground pt-px text-[0.90625rem]">
                  {name}
                </dt>
                <dd className="min-w-0 font-medium">
                  <AnswerText question={question} given={given} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {explanation && (
          <p className="text-muted-foreground mt-2 text-[0.90625rem] leading-normal">
            {explanation}
          </p>
        )}
        {note && (
          <figure className="bg-panel mt-3 flex gap-2.75 rounded-[0.875rem] px-3.75 py-3 text-[0.9375rem] leading-[1.45]">
            <PersonAvatar
              accountId={teacher.id}
              src={teacher.image}
              size={28}
            />
            <div className="min-w-0">
              <blockquote className="break-words whitespace-pre-line">
                {note}
              </blockquote>
              <figcaption className="text-muted-foreground mt-0.5 text-[0.84375rem]">
                {teacher.name}
              </figcaption>
            </div>
          </figure>
        )}
      </div>
    </li>
  );
}

type Shown = "all" | "wrong" | "right";

/** What went wrong comes first, because that is what one can learn from. */
export function AnswerList({
  questions,
  ...row
}: { questions: AnsweredQuestion[] } & Omit<
  React.ComponentProps<typeof AnswerRow>,
  "question"
>) {
  const isRight = ({ mark, points }: AnsweredQuestion) =>
    mark !== null && mark >= points;
  const right = questions.filter(isRight);
  const wrong = questions.filter((question) => !isRight(question));
  const [shown, setShown] = useState<Shown>(wrong.length > 0 ? "wrong" : "all");
  const list = { all: questions, wrong, right }[shown];
  return (
    <>
      <TabRow
        label="Which answers"
        value={shown}
        onChange={setShown}
        tabs={[
          { name: "all", label: "All", count: questions.length },
          { name: "wrong", label: "To look at", count: wrong.length },
          { name: "right", label: "Right", count: right.length },
        ]}
        className="mt-6.5 mb-1.5"
      />
      {list.length > 0 ? (
        <ol className="divide-line divide-y">
          {list.map((question) => (
            <AnswerRow key={question.number} question={question} {...row} />
          ))}
        </ol>
      ) : (
        <p className="text-muted-foreground py-6">
          {shown === "wrong"
            ? "Every answer was right."
            : "No answer was completely right this time."}
        </p>
      )}
    </>
  );
}
