"use client";

import { useId } from "react";
import { Check, X } from "lucide-react";

import { capital, dayName, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Switch } from "@tutly/ui/switch";
import { cn } from "@tutly/utils";

import { HandInMenu } from "./HandInMenu";
import { MOST } from "./HandInRow";
import type { QueueItem } from "./Stage";

const FAILED_SHOWN = 4;
/** Until there are sentences of one's own. */
const FIRST_SENTENCES = [
  "Clean code",
  "Breaks on a small screen",
  "Say why you did it this way",
];

export interface Draft {
  score: number | null;
  words: string;
  /** The student may show these words on their profile. */
  mayShow: boolean;
}

/** "8 of 10". Older marks can be higher, with a limit nobody stored. */
export const markWords = (score: number) =>
  score > MOST ? String(score) : `${score} of ${MOST}`;

export interface MarkPanelProps {
  item: QueueItem;
  draft: Draft;
  sentences: readonly string[];
  onChange: (draft: Draft) => void;
  onSave: () => void;
  canSave: boolean;
  /** Somebody else still waits for a mark. */
  hasNext: boolean;
  onDeleted: () => void;
}

export function MarkPanel({
  item,
  draft,
  sentences,
  onChange,
  onSave,
  canSave,
  hasNext,
  onDeleted,
}: MarkPanelProps) {
  const field = useId();
  const { person, handedInAt, tests, byTests, attempt, attempts } = item;
  const { score, words } = draft;
  const [firstName] = person.name.split(" ");
  const quick = (sentences.length > 0 ? sentences : FIRST_SENTENCES).filter(
    (sentence) => !words.includes(sentence),
  );
  return (
    <>
      <header className="flex items-center gap-3 leading-[1.35]">
        <PersonAvatar accountId={person.id} src={person.image} size={44} />
        <div className="min-w-0">
          <h2 className="truncate text-[1.0625rem] font-semibold tracking-[-0.02em]">
            {person.name}
          </h2>
          <p className="text-muted-foreground text-[0.84375rem]">
            {capital(dayName(handedInAt))}, {timeOfDay(handedInAt)}
            {attempts > 1 && `, attempt ${attempt} of ${attempts}`}
          </p>
        </div>
        <HandInMenu item={item} onDeleted={onDeleted} />
      </header>

      {(tests || byTests) && (
        <section className="border-line mt-4.5 border-t pt-4">
          <h3 className="flex items-baseline justify-between text-[0.96875rem] font-semibold">
            Tests
            {byTests && (
              <span>
                {byTests.score}
                {byTests.maxScore && ` of ${byTests.maxScore}`}
              </span>
            )}
          </h3>
          {tests && (
            <p className="text-muted-foreground mt-1 flex items-center gap-1.75 text-[0.90625rem]">
              {tests.passed === tests.total && (
                <Check className="text-success size-4" aria-hidden />
              )}
              {tests.passed} of {tests.total} pass
            </p>
          )}
          {tests && tests.passed < tests.total && (
            <FailedTests submissionId={item.id} />
          )}
        </section>
      )}

      <section className="border-line mt-4.5 border-t pt-4">
        <h3
          id={`${field}-mark`}
          className="flex items-baseline justify-between text-[0.96875rem] font-semibold"
        >
          Your mark
          {score !== null && <span>{markWords(score)}</span>}
        </h3>
        <div
          role="group"
          aria-labelledby={`${field}-mark`}
          className="mt-3 grid grid-cols-6 gap-1.5"
        >
          {Array.from({ length: MOST + 1 }, (_, mark) => (
            <button
              key={mark}
              type="button"
              aria-pressed={score === mark}
              onClick={() =>
                onChange({ ...draft, score: score === mark ? null : mark })
              }
              className={cn(
                "h-9.5 cursor-pointer rounded-[0.625rem] font-[550] transition-colors duration-150 max-md:h-11",
                score === mark
                  ? "bg-primary text-primary-foreground font-[650]"
                  : "bg-track hover:bg-(--quiet-hover)",
              )}
            >
              {mark}
            </button>
          ))}
        </div>
      </section>

      <section className="border-line mt-4.5 border-t pt-4">
        <label
          htmlFor={field}
          className="flex items-baseline justify-between gap-2 text-[0.96875rem] font-semibold"
        >
          A sentence for {firstName}
          <span className="text-muted-foreground text-[0.84375rem] font-normal">
            if you like
          </span>
        </label>
        <textarea
          id={field}
          value={words}
          maxLength={4000}
          rows={3}
          onChange={(event) =>
            onChange({ ...draft, words: event.target.value })
          }
          className="bg-background dark:bg-raised max-md:bg-track dark:max-md:bg-track focus-visible:ring-ring mt-2.5 block field-sizing-content max-h-60 min-h-22 w-full resize-none rounded-xl px-3.5 py-2.75 text-base leading-normal outline-none focus-visible:ring-2 md:text-[0.90625rem]"
        />
        {quick.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {quick.map((sentence) => (
              <button
                key={sentence}
                type="button"
                onClick={() =>
                  onChange({
                    ...draft,
                    words: [words.trim(), sentence].filter(Boolean).join(". "),
                  })
                }
                className="bg-track max-w-full cursor-pointer truncate rounded-full px-2.75 py-1 text-[0.8125rem] leading-normal font-medium transition-colors duration-150 hover:bg-(--quiet-hover) max-md:py-1.75"
              >
                {sentence}
              </button>
            ))}
          </div>
        )}
        {words.trim() !== "" && (
          <div className="mt-3.5 flex items-center gap-2.5">
            <Switch
              id={`${field}-show`}
              checked={draft.mayShow}
              onCheckedChange={(mayShow) => onChange({ ...draft, mayShow })}
            />
            <label
              htmlFor={`${field}-show`}
              className="cursor-pointer text-[0.90625rem]"
            >
              {firstName} may show this on the profile
            </label>
          </div>
        )}
      </section>

      <footer className="mt-auto grid gap-2.5 pt-4">
        {byTests?.maxScore && score !== null && score <= MOST && (
          <p className="text-muted-foreground flex items-baseline justify-between">
            Together
            <b className="text-foreground text-[1.375rem] font-[650] tracking-[-0.03em]">
              {byTests.score + score} of {byTests.maxScore + MOST}
            </b>
          </p>
        )}
        <Button
          size="lg"
          className="w-full"
          disabled={!canSave}
          onClick={onSave}
        >
          {hasNext ? "Save, next student" : "Save"}
        </Button>
        <p className="text-muted-foreground text-center text-[0.8125rem] max-md:hidden">
          Keys 0 to 9 give the mark, Ctrl Enter saves
        </p>
      </footer>
    </>
  );
}

function FailedTests({ submissionId }: { submissionId: string }) {
  const { data } = api.testRuns.getForSubmission.useQuery(
    { submissionId, limit: 1 },
    { staleTime: 60_000 },
  );
  const { results = [] } = (data?.[0]?.outputSummary ?? {}) as {
    results?: { title: string; passed?: boolean }[];
  };
  const failed = results.filter(({ passed }) => !passed);
  if (failed.length === 0) return null;
  return (
    <ul className="text-muted-foreground mt-1.5 text-[0.84375rem]">
      {failed.slice(0, FAILED_SHOWN).map(({ title }, index) => (
        <li key={index} className="flex items-start gap-1.75 py-0.5">
          <X className="mt-0.75 size-3.5 shrink-0" aria-label="Fails" />
          <span className="min-w-0 break-words">
            {capital(title.split(" > ").at(-1)!.trim())}
          </span>
        </li>
      ))}
      {failed.length > FAILED_SHOWN && (
        <li className="py-0.5 pl-5.25">
          And {failed.length - FAILED_SHOWN} more
        </li>
      )}
    </ul>
  );
}
