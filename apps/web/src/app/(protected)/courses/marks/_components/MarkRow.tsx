import { memo, useRef, useState } from "react";

import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import type { BookStudent } from "./book";
import { markText } from "./book";
import type { Score } from "./pasted-marks";
import { readScore } from "./pasted-marks";

interface Field {
  score: Score | undefined;
  /** Did not reach the server. */
  hasFailed: boolean;
  outOf: number;
  onSave: (username: string, score: Score | undefined) => void;
  /** To the field of the next student. */
  onNext: (from: HTMLInputElement) => void;
}

/** One student and the field for the mark. Saved when the cursor leaves it. */
export const MarkRow = memo(function MarkRow({
  person,
  ...field
}: Field & { person: BookStudent["person"] }) {
  const { id, name, username, image } = person;
  return (
    <li
      data-slot="row"
      className="flex flex-wrap items-center gap-x-3 py-2.5 md:gap-x-3.5"
    >
      <PersonAvatar accountId={id} src={image} size={38} />
      <div className="min-w-0 flex-1">
        <p className="text-item truncate">{name}</p>
        <p className="text-muted-foreground text-small truncate">{username}</p>
      </div>
      {/* A mark that came from elsewhere starts the field anew. */}
      <MarkField
        key={markText(field.score)}
        name={name}
        username={username}
        {...field}
      />
    </li>
  );
});

function problemOf(text: string, outOf: number) {
  if (text === "") return undefined;
  const score = readScore(text);
  if (score === undefined) return `“${text}” is not a mark`;
  if (score !== null && score > outOf) return `${score} is more than ${outOf}`;
  return undefined;
}

function MarkField({
  name,
  username,
  score,
  hasFailed,
  outOf,
  onSave,
  onNext,
}: Field & { name: string; username: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [isHere, setHere] = useState(false);
  const [problem, setProblem] = useState<string>();
  const saved = markText(score);

  const finish = () => {
    const field = input.current;
    if (!field) return;
    const text = field.value.trim();
    const wrong = problemOf(text, outOf);
    setProblem(wrong);
    if (wrong) return;
    const next = text === "" ? undefined : readScore(text);
    field.value = markText(next);
    if (next !== score || hasFailed) onSave(username, next);
  };
  const words = problem ?? (hasFailed ? "Not saved" : undefined);
  return (
    <div
      className="contents"
      onFocus={() => setHere(true)}
      onBlur={() => setHere(false)}
    >
      {words && !isHere && (
        <p
          role="alert"
          className="text-danger text-small max-md:order-last max-md:basis-full max-md:pt-1.5 max-md:pl-12.5"
        >
          {words}
        </p>
      )}
      {hasFailed && !problem && !isHere && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onSave(username, score)}
        >
          Try again
        </Button>
      )}
      {isHere && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          tabIndex={-1}
          // Otherwise the field would be left, and saved, before the click.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (!input.current) return;
            input.current.value = markText(null);
            onNext(input.current);
          }}
        >
          Absent
        </Button>
      )}
      <input
        ref={input}
        data-mark
        defaultValue={saved}
        aria-label={`Mark of ${name}, out of ${outOf}`}
        aria-invalid={!!words && !isHere}
        inputMode="decimal"
        enterKeyHint="next"
        autoComplete="off"
        maxLength={12}
        placeholder=" "
        onFocus={(event) => event.currentTarget.select()}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onNext(event.currentTarget);
          } else if (event.key === "Escape") {
            event.currentTarget.value = saved;
            event.currentTarget.blur();
          }
        }}
        className={cn(
          "h-9.5 w-19 rounded-xl px-3 text-right text-base font-[550] tabular-nums",
          "placeholder-shown:bg-panel hover:bg-panel outline-0 -outline-offset-2",
          "focus:bg-background focus:outline-foreground focus:outline-2",
          "aria-invalid:text-danger aria-invalid:outline-danger aria-invalid:outline-2",
          saved === "Ab" && "not-focus:text-muted-foreground",
        )}
      />
    </div>
  );
}
