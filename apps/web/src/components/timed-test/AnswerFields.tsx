"use client";

import { Check } from "lucide-react";

import type { Given } from "@tutly/utils/papers";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { cn } from "@tutly/utils";

import { OptionText, QuestionText } from "./QuestionText";

/** As the server sends it: by number and place, without ids. */
export interface ShownQuestion {
  number: number;
  part: number;
  kind:
    | "SINGLE_CHOICE"
    | "MULTIPLE_CHOICE"
    | "BLANKS"
    | "MATCH"
    | "OUTPUT"
    | "TEXT"
    | "EXERCISE";
  text: string;
  points: number;
  wrong?: number;
  options?: string[];
  left?: string[];
  right?: string[];
  blanks?: number;
  maxWords?: number;
  exerciseId?: string;
}

interface Field {
  question: ShownQuestion;
  given: Given | null;
  onChange: (given: Given | null) => void;
}

/** After a click on what is chosen already, it is empty again. */
export function toggled(
  { kind }: Pick<ShownQuestion, "kind">,
  given: Given | null,
  place: number,
): number[] | null {
  const chosen = Array.isArray(given) ? (given as number[]) : [];
  const isOn = chosen.includes(place);
  if (kind === "SINGLE_CHOICE") return isOn ? null : [place];
  const next = isOn
    ? chosen.filter((other) => other !== place)
    : [...chosen, place].sort((a, b) => a - b);
  return next.length > 0 ? next : null;
}

function Choices({ question, given, onChange }: Field) {
  const isMany = question.kind === "MULTIPLE_CHOICE";
  const chosen = Array.isArray(given) ? (given as number[]) : [];
  return (
    <>
      {isMany && (
        <p className="text-muted-foreground mt-1">Choose all that are right.</p>
      )}
      <div
        role={isMany ? "group" : "radiogroup"}
        aria-labelledby="question"
        className="mt-6 grid gap-2"
      >
        {question.options!.map((option, place) => {
          const isOn = chosen.includes(place);
          return (
            <button
              key={place}
              type="button"
              role={isMany ? "checkbox" : "radio"}
              aria-checked={isOn}
              onClick={() => onChange(toggled(question, given, place))}
              className={cn(
                "bg-panel focus-visible:ring-foreground/40 rounded-box flex min-h-15 w-full cursor-pointer items-center gap-3.75 py-3 pr-4 pl-4.5 text-left text-[1.03125rem] leading-[1.4] outline-none focus-visible:ring-3",
                isOn && "ring-foreground font-[550] ring-2 ring-inset",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "bg-background grid size-6 shrink-0 place-items-center ring-2 ring-inset",
                  isMany ? "rounded-[7px]" : "rounded-full",
                  isOn
                    ? isMany
                      ? "bg-foreground text-background ring-foreground"
                      : "ring-foreground ring-7"
                    : "ring-muted-foreground/45",
                )}
              >
                {isOn && isMany && <Check className="size-3.5" />}
              </span>
              <span className="min-w-0 flex-1 break-words">
                <OptionText text={option} />
              </span>
              {place < 9 && (
                <kbd
                  aria-hidden
                  className="bg-track text-muted-foreground grid size-6.5 shrink-0 place-items-center rounded-[7px] font-sans text-[0.78125rem] font-semibold max-md:hidden"
                >
                  {place + 1}
                </kbd>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

const FIELD =
  "bg-panel focus:ring-foreground rounded-item outline-none focus:bg-transparent focus:ring-2 focus:ring-inset";

/** Words of a browser or a phone would give the answer away. */
const PLAIN = {
  autoComplete: "off",
  autoCorrect: "off",
  autoCapitalize: "off",
  spellCheck: false,
} as const;

function Blanks({ question, given, onChange }: Field) {
  const words = Array.isArray(given) ? (given as string[]) : [];
  const count = question.blanks ?? 0;
  const change = (index: number, word: string) => {
    const next = Array.from({ length: count }, (_, at) =>
      at === index ? word : (words[at] ?? ""),
    );
    onChange(next.some((entry) => entry.trim()) ? next : null);
  };
  return (
    <QuestionText
      id="question"
      text={question.text}
      blank={(index) => (
        <input
          {...PLAIN}
          type="text"
          maxLength={200}
          value={words[index] ?? ""}
          onChange={(event) => change(index, event.target.value)}
          aria-label={`Blank ${index + 1} of ${count}`}
          className={cn(
            FIELD,
            "mx-1 inline-block h-10.5 max-w-full px-3.5 align-middle leading-none font-[550]",
          )}
          style={{ width: `${Math.max(9, (words[index] ?? "").length + 4)}ch` }}
        />
      )}
    />
  );
}

const NOTHING = "none";

function Matches({ question, given, onChange }: Field) {
  const left = question.left ?? [];
  const right = question.right ?? [];
  const places = Array.isArray(given) ? (given as (number | null)[]) : [];
  const change = (index: number, value: string) => {
    const next = left.map((_, at) =>
      at === index
        ? value === NOTHING
          ? null
          : Number(value)
        : (places[at] ?? null),
    );
    onChange(next.some((place) => place !== null) ? next : null);
  };
  return (
    <ul className="divide-line mt-5 divide-y">
      {left.map((entry, index) => {
        const place = places[index] ?? null;
        return (
          <li
            key={index}
            className="grid items-center gap-2 py-3.5 text-[1.03125rem] md:grid-cols-[minmax(0,1fr)_15.625rem] md:gap-5 md:py-2.5"
          >
            <span id={`left-${index}`}>
              <OptionText text={entry} />
            </span>
            <Select
              value={place === null ? "" : String(place)}
              onValueChange={(value) => change(index, value)}
            >
              <SelectTrigger aria-labelledby={`left-${index}`}>
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                {right.map((text, at) => (
                  <SelectItem key={at} value={String(at)}>
                    {text}
                  </SelectItem>
                ))}
                {place !== null && (
                  <SelectItem value={NOTHING}>Leave it empty</SelectItem>
                )}
              </SelectContent>
            </Select>
          </li>
        );
      })}
    </ul>
  );
}

function Output({ given, onChange }: Field) {
  const text = typeof given === "string" ? given : "";
  return (
    <label className="mt-6 block">
      <b className="text-small mb-2 block font-semibold">Your answer</b>
      <textarea
        {...PLAIN}
        rows={Math.min(8, Math.max(1, text.split("\n").length))}
        maxLength={5_000}
        value={text}
        onChange={(event) => onChange(event.target.value || null)}
        className={cn(
          FIELD,
          "block min-h-10.5 w-full max-w-95 resize-none px-3.5 py-2.25 font-mono text-[0.9375rem] leading-6 [font-variant-ligatures:none]",
        )}
      />
    </label>
  );
}

const countWords = (text: string) =>
  text.trim().split(/\s+/).filter(Boolean).length;

function Writing({ question, given, onChange }: Field) {
  const text = typeof given === "string" ? given : "";
  const words = countWords(text);
  const { maxWords } = question;
  return (
    <>
      <textarea
        aria-labelledby="question"
        rows={7}
        maxLength={20_000}
        value={text}
        onChange={(event) => onChange(event.target.value || null)}
        className="focus:ring-foreground ring-muted-foreground/35 rounded-box mt-4.5 block min-h-44 w-full resize-y bg-transparent px-4.5 py-4 text-[1.03125rem] leading-[1.6] ring-1 outline-none ring-inset focus:ring-2"
      />
      <p className="text-muted-foreground text-small mt-2 flex justify-between gap-4">
        <span className={cn(maxWords && words > maxWords && "text-foreground")}>
          {maxWords
            ? `${words} of ${maxWords} words`
            : `${words} ${words === 1 ? "word" : "words"}`}
        </span>
        <span>Your teacher reads this one.</span>
      </p>
    </>
  );
}

/** The question and the place for its answer, everything except code. */
export function AnswerFields(field: Field) {
  const { question } = field;
  if (question.kind === "BLANKS") return <Blanks {...field} />;
  return (
    <>
      <QuestionText id="question" text={question.text} />
      {question.options && <Choices {...field} />}
      {question.kind === "MATCH" && <Matches {...field} />}
      {question.kind === "OUTPUT" && <Output {...field} />}
      {question.kind === "TEXT" && <Writing {...field} />}
    </>
  );
}
