"use client";

import { ChevronDown, ChevronRight, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import CodeEditor from "@/components/exercise/CodeEditor";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Input } from "@tutly/ui/input";
import { Section } from "@tutly/ui/section";
import { functionStarter, programStarter } from "@tutly/utils/code-functions";
import { type Language, LANGUAGES } from "@tutly/utils/code-run";

import {
  type Form,
  languagesOf,
  ignoresOrder,
  PROGRAM_LANGUAGES,
} from "../_lib/form";
import { Choice } from "./Choice";
import { AREA, Field, INPUT } from "./Field";

const NUMBERS = ["none", "one", "two", "three", "four", "five", "six"];

function languageWords(form: Form) {
  const { languages } = form;
  if (languages.length === 0)
    return `All ${NUMBERS[PROGRAM_LANGUAGES.length] ?? PROGRAM_LANGUAGES.length}`;
  return languages.map((language) => LANGUAGES[language].name).join(", ");
}

const SECONDS = [1, 2, 3, 5, 10];

/** Everything that has a value already. */
export function More({
  form,
  onChange,
}: {
  form: Form;
  onChange: (changes: Partial<Form>) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const languages = languagesOf(form);
  const [shown, setShown] = useState<Language | null>(null);
  const starterLanguage =
    shown && languages.includes(shown) ? shown : form.language;

  if (!isOpen)
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="border-line hover:bg-panel text-muted-foreground text-small mt-7 flex w-full cursor-pointer items-center gap-3 border-y py-3.5 text-left transition-colors duration-150"
      >
        <SlidersHorizontal className="size-4.25" />
        <span className="flex-1 leading-[1.4]">
          <b className="text-foreground text-item block">More</b>
          {form.kind === "SQL"
            ? "Time, the order of the rows, level"
            : "Languages, time, how answers are compared, level"}
        </span>
        <ChevronRight className="size-4.25" />
      </button>
    );

  const isSql = form.kind === "SQL";
  const made =
    starterLanguage === "sql"
      ? ""
      : form.kind === "FUNCTION" && form.signature
        ? functionStarter(starterLanguage, form.signature)
        : programStarter(starterLanguage);
  return (
    <Section title="More">
      <div className="grid gap-x-5 gap-y-5.5 md:grid-cols-2">
        {!isSql && (
          <Field label="Languages" note="Students choose. SQL stands alone.">
            {({ id }) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  id={id}
                  className="bg-panel focus-visible:outline-foreground flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[0.875rem] px-3.5 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2"
                >
                  <span className="truncate">{languageWords(form)}</span>
                  <ChevronDown className="text-muted-foreground size-4 shrink-0" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-52">
                  {PROGRAM_LANGUAGES.map((language) => (
                    <DropdownMenuCheckboxItem
                      key={language}
                      checked={languages.includes(language)}
                      onSelect={(event) => event.preventDefault()}
                      onCheckedChange={(isOn) => {
                        const next = PROGRAM_LANGUAGES.filter((other) =>
                          other === language ? isOn : languages.includes(other),
                        );
                        if (next.length === 0) return;
                        onChange({
                          languages:
                            next.length === PROGRAM_LANGUAGES.length
                              ? []
                              : next,
                        });
                      }}
                    >
                      {LANGUAGES[language].name}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </Field>
        )}
        <Field
          label="Time for each test"
          note="Slower languages get more by themselves."
        >
          {({ id }) => (
            <Choice
              id={id}
              label="Time for each test"
              value={String(form.seconds)}
              options={[...new Set([...SECONDS, form.seconds])]
                .sort((a, b) => a - b)
                .map((seconds) => ({
                  value: String(seconds),
                  label: `${seconds} ${seconds === 1 ? "second" : "seconds"}`,
                }))}
              onChange={(seconds) => onChange({ seconds: Number(seconds) })}
            />
          )}
        </Field>
        {isSql ? (
          <Field
            label="Order of the rows"
            note="It matters by itself when your query says ORDER BY."
          >
            {({ id }) => (
              <Choice
                id={id}
                label="Order of the rows"
                value={ignoresOrder(form) ? "any" : "same"}
                options={[
                  { value: "same", label: "As in your answer" },
                  { value: "any", label: "Does not matter" },
                ]}
                onChange={(next) => onChange({ anyOrder: next === "any" })}
              />
            )}
          </Field>
        ) : (
          <Field
            label="Compare"
            note="Spaces at the end of a line never count."
          >
            {({ id }) => (
              <Choice
                id={id}
                label="Compare"
                value={form.anyOrder ? "any" : form.by}
                options={[
                  { value: "lines", label: "Line by line" },
                  { value: "any", label: "Lines in any order" },
                  { value: "words", label: "Only the words" },
                  { value: "exact", label: "Every sign counts" },
                ]}
                onChange={(next) =>
                  onChange(
                    next === "any"
                      ? { by: "lines", anyOrder: true }
                      : { by: next, anyOrder: null },
                  )
                }
              />
            )}
          </Field>
        )}
        {!isSql && (
          <Field
            label="Numbers may differ by"
            note="For example 0.001 for decimals."
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="number"
                min={0}
                max={1}
                step="any"
                value={form.tolerance}
                onChange={({ target }) =>
                  onChange({
                    tolerance: Math.min(1, Math.max(0, Number(target.value))),
                  })
                }
                className={INPUT}
              />
            )}
          </Field>
        )}
        <Field label="Level">
          {({ id }) => (
            <Choice
              id={id}
              label="Level"
              value={form.difficulty ?? "NONE"}
              options={[
                { value: "NONE", label: "Not said" },
                { value: "EASY", label: "Easy" },
                { value: "MEDIUM", label: "Medium" },
                { value: "HARD", label: "Hard" },
              ]}
              onChange={(next) =>
                onChange({ difficulty: next === "NONE" ? null : next })
              }
            />
          )}
        </Field>
        <Field label="Topics" note="With a comma between two.">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={form.topics}
              placeholder="Lists, Loops"
              onChange={({ target }) => onChange({ topics: target.value })}
              className={INPUT}
            />
          )}
        </Field>
      </div>
      {isSql ? (
        <Field
          label="Look at"
          className="mt-5.5"
          note="Only for exercises that change tables: this query runs after the student's statements, and its rows are compared."
        >
          {() => (
            <div className={`${AREA} h-24 overflow-hidden`}>
              <CodeEditor
                language="sql"
                label="Query that reads the changed tables"
                value={form.readWith}
                onChange={(readWith) => onChange({ readWith })}
                size={13.5}
              />
            </div>
          )}
        </Field>
      ) : (
        <Field
          label="Start with"
          className="mt-5.5"
          note="What students find in the editor. Made for every language, unless you change it."
          aside={
            <Choice
              isPlain
              label="Start with, language"
              value={starterLanguage}
              options={languages.map((language) => ({
                value: language,
                label: LANGUAGES[language].name,
              }))}
              onChange={setShown}
            />
          }
        >
          {() => (
            <div className={`${AREA} h-44 overflow-hidden`}>
              <CodeEditor
                key={starterLanguage}
                language={starterLanguage}
                label="Starter code"
                value={form.starters[starterLanguage] ?? made}
                onChange={(starter) => {
                  const starters = { ...form.starters };
                  if (starter === made) delete starters[starterLanguage];
                  else starters[starterLanguage] = starter;
                  onChange({ starters });
                }}
                size={13.5}
              />
            </div>
          )}
        </Field>
      )}
    </Section>
  );
}
