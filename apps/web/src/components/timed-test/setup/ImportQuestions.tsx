"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";

import { loadWithRetry } from "@/lib/load-with-retry";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Facts, Panel } from "@tutly/ui/panel";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import { countBlanks, fingerprintOf } from "@tutly/utils/papers";
import {
  asText,
  checkAgain,
  readPasted,
  type Imported,
  type ImportedQuestion,
  type NewQuestion,
} from "@tutly/utils/papers/import";

import type { SavedQuestion } from "./QuestionDialog";
import { plainText } from "../question-text";
import { draftOf, readDraft } from "./question-form";
import { QuestionDialog } from "./QuestionDialog";
import { KIND_WORDS } from "./test-form";

const FILES = ".docx,.xlsx,.xls,.csv,.txt,.xml,.zip";
const SHOWN = 4;

const EXAMPLE = `1. Which key may be empty in a row?
A) Primary key
B) Foreign key
Answer: B`;

type Reading = Imported & { name: string };

const loadReader = () => loadWithRetry(() => import("../read-file"));

/** Where questions come from: a field to paste into, and a file. */
function Source({ onRead }: { onRead: (reading: Reading) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [isOver, setIsOver] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const read = async (name: string, work: () => Promise<Imported>) => {
    setIsReading(true);
    try {
      onRead({ name, ...(await work()) });
    } catch (error) {
      toast.failed("read this", error);
    } finally {
      setIsReading(false);
    }
  };
  const readFile = (picked: File | undefined) =>
    picked &&
    read(picked.name, async () =>
      (await loadReader()).readQuestionFile(picked),
    );
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsOver(false);
        void readFile(event.dataTransfer.files[0]);
      }}
      className={cn(
        "max-w-180 rounded-xl",
        isOver && "outline-ring outline-2 outline-offset-6",
      )}
    >
      <Textarea
        value={text}
        aria-label="Questions"
        placeholder={EXAMPLE}
        onChange={(event) => setText(event.currentTarget.value)}
        className="min-h-64"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <Button
          disabled={!text.trim() || isReading}
          onClick={() =>
            void read("Pasted text", () => Promise.resolve(readPasted(text)))
          }
        >
          Read the questions
        </Button>
        <Button
          variant="secondary"
          disabled={isReading}
          onClick={() => file.current?.click()}
        >
          <Upload />
          Choose a file
        </Button>
        <input
          ref={file}
          type="file"
          accept={FILES}
          hidden
          onChange={(event) => {
            void readFile(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </div>
      <p className="text-muted-foreground text-small mt-4">
        Paste from anywhere, or choose a file: Word, Excel, CSV, text, a quiz
        export as XML, or several of them in one zip. Nothing is kept before you
        have looked at it.
      </p>
    </div>
  );
}

/** The word that is missing, or the option that is right. */
function Repair({
  item,
  onChange,
  onOpen,
}: {
  item: ImportedQuestion;
  onChange: (item: ImportedQuestion) => void;
  /** For more than one thing. */
  onOpen: () => void;
}) {
  const { unfinished, repair } = item;
  const [words, setWords] = useState<string[]>([]);
  if (!unfinished) return null;
  const { content } = unfinished;
  const fix = (changed: NewQuestion) => onChange(checkAgain(item, changed));

  if (repair === "TEXT")
    return (
      <Button
        size="sm"
        variant="secondary"
        onClick={() => fix(asText(unfinished))}
      >
        Make it a text
      </Button>
    );
  if (repair === "CHOOSE" && "options" in content.body) {
    const { options } = content.body;
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" variant="secondary">
            Choose it
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-2">
          {options.map(({ id, text }) => (
            <button
              key={id}
              type="button"
              onClick={() =>
                fix({
                  ...unfinished,
                  content: {
                    ...content,
                    answer: { ...content.answer, right: [id] },
                  } as typeof content,
                })
              }
              className="hover:bg-soft w-full cursor-pointer rounded-lg px-3 py-2 text-left"
            >
              {text}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    );
  }
  if (repair === "WORDS") {
    const count =
      content.kind === "BLANKS" ? Math.max(1, countBlanks(content.text)) : 1;
    const draft = draftOf(content);
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" variant="secondary">
            {count === 1 ? "Add the word" : "Add the words"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 p-3">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              fix({
                ...unfinished,
                content: readDraft({ ...draft, words, output: words[0] ?? "" })
                  .content,
              });
            }}
            className="grid gap-2"
          >
            {Array.from({ length: count }, (_, place) => (
              <Input
                key={place}
                autoFocus={place === 0}
                autoComplete="off"
                value={words[place] ?? draft.words[place] ?? ""}
                aria-label={`Blank ${place + 1}`}
                placeholder="stack | a stack"
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setWords(
                    Array.from({ length: count }, (_, other) =>
                      other === place
                        ? value
                        : (words[other] ?? draft.words[other] ?? ""),
                    ),
                  );
                }}
              />
            ))}
            <Button type="submit" size="sm">
              Done
            </Button>
          </form>
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <Button size="sm" variant="secondary" onClick={onOpen}>
      Open
    </Button>
  );
}

/** Reads questions, says what is wrong with some, and takes the others. */
export function ImportQuestions({
  isForTest = false,
  onTaken,
  onDone,
}: {
  /** A test also gets those that were there before. */
  isForTest?: boolean;
  /** In the order of the file, also those that were there before. */
  onTaken: (questions: SavedQuestion[]) => void;
  /** Nothing is left to do. */
  onDone: () => void;
}) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [isAll, setIsAll] = useState(false);
  const [opened, setOpened] = useState<ImportedQuestion | null>(null);
  const utils = api.useUtils();
  const take = api.questions.import.useMutation({
    onSuccess: () => void utils.questions.invalidate(),
  });

  const items = reading?.questions ?? [];
  const ready = items.flatMap((item) =>
    item.question
      ? [{ ...item, print: fingerprintOf(item.question.content) }]
      : [],
  );
  const bad = items.filter(({ question }) => !question);
  const { data: doubles } = api.questions.findDoubles.useQuery(
    { fingerprints: [...new Set(ready.map(({ print }) => print))] },
    { enabled: ready.length > 0 },
  );
  if (!reading) return <Source onRead={setReading} />;

  const known = new Map(doubles?.map((row) => [row.fingerprint, row.id]));
  const fresh = ready.filter(({ print }) => !known.has(print));
  const taking = isForTest ? ready.length : fresh.length;
  const change = (before: ImportedQuestion, after: ImportedQuestion | null) =>
    setReading({
      ...reading,
      questions: reading.questions.flatMap((item) =>
        item === before ? (after ?? []) : item,
      ),
    });

  const takeAll = async () => {
    try {
      const result =
        fresh.length > 0
          ? await take.mutateAsync({
              questions: fresh.map(({ question }) => question!),
            })
          : { added: [], doubles: [], refused: [] };
      const leftOut = new Set([
        ...result.doubles,
        ...result.refused.map(({ index }) => index),
      ]);
      const taken = fresh.filter((_, index) => !leftOut.has(index));
      const ids = new Map(known);
      taken.forEach(({ print }, index) => {
        const row = result.added[index];
        if (row) ids.set(print, row.id);
      });
      onTaken(
        ready.flatMap(({ print, question }) => {
          const id = ids.get(print);
          const { content, points = 100 } = question!;
          return id
            ? [{ id, points, kind: content.kind, text: content.text }]
            : [];
        }),
      );
      toast.done(`${plural(result.added.length, "question")} added`);
      if (bad.length === 0) onDone();
      else setReading({ ...reading, questions: bad, skipped: [] });
    } catch (error) {
      toast.failed("take the questions", error);
    }
  };

  const shown = isAll ? ready : ready.slice(0, SHOWN);
  const count = (number: number) => (
    <span className="text-muted-foreground text-small">{number}</span>
  );
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10">
      <div className="min-w-0">
        {items.length === 0 && (
          <p className="text-muted-foreground">
            No question was found in it. Every question needs a number or an
            empty line before it, and an answer.
          </p>
        )}
        {bad.length > 0 && (
          <Section
            title={bad.length === 1 ? "This one needs you" : "These need you"}
            aside={count(bad.length)}
            className="mt-0 mb-9"
          >
            <ul className="divide-line divide-y">
              {bad.map((item, index) => (
                <li
                  key={`${item.where}-${index}`}
                  className="flex items-center gap-4 py-3.25 max-md:flex-wrap"
                >
                  <div className="min-w-0 leading-[1.45] max-md:w-full md:flex-1">
                    <p className="text-muted-foreground text-[0.84375rem]">
                      {item.where}
                    </p>
                    <p className="text-item">{item.beginning}</p>
                    <p className="text-[0.90625rem]">
                      {item.problems.join(". ")}.
                    </p>
                  </div>
                  <Repair
                    item={item}
                    onChange={(changed) => change(item, changed)}
                    onOpen={() => setOpened(item)}
                  />
                </li>
              ))}
            </ul>
          </Section>
        )}
        {ready.length > 0 && (
          <Section
            title="Ready"
            aside={count(ready.length)}
            className="mt-0 mb-9"
          >
            <Rows>
              {shown.map(({ question, print, notes, where }, index) => (
                <Row
                  key={`${where}-${index}`}
                  className="py-2.5"
                  lead={
                    <span className="bg-soft text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full text-[0.84375rem] font-semibold">
                      {index + 1}
                    </span>
                  }
                  title={plainText(question!.content.text)}
                  facts={
                    <>
                      {KIND_WORDS[question!.content.kind]}
                      {notes.map((note) => (
                        <span key={note}>{note}</span>
                      ))}
                    </>
                  }
                >
                  {known.has(print) && (
                    <span className="bg-soft shrink-0 rounded-lg px-2.5 py-1 text-[0.84375rem] font-medium">
                      You have this one
                    </span>
                  )}
                </Row>
              ))}
            </Rows>
            {ready.length > SHOWN && !isAll && (
              <Button
                variant="secondary"
                className="mt-3 w-full"
                onClick={() => setIsAll(true)}
              >
                Show all {ready.length}
              </Button>
            )}
          </Section>
        )}
        {reading.skipped.length > 0 && (
          <details className="text-muted-foreground text-small">
            <summary className="cursor-pointer font-medium">
              {plural(reading.skipped.length, "line")} left out, because{" "}
              {reading.skipped.length === 1 ? "it belongs" : "they belong"} to
              no question
            </summary>
            <ul className="mt-2 grid gap-1">
              {reading.skipped.map(({ where, text }, index) => (
                <li key={index}>
                  {where}: {text}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <Panel title={reading.name} className="max-lg:mt-2">
        <Facts
          items={[
            { name: "Found", value: items.length },
            { name: "Ready", value: ready.length },
            ...(known.size > 0
              ? [
                  {
                    name: "You have already",
                    value: ready.length - fresh.length,
                  },
                ]
              : []),
          ]}
        />
        <div className="mt-4 grid gap-2">
          {taking > 0 && (
            <Button disabled={take.isPending} onClick={() => void takeAll()}>
              Take {plural(taking, "question")}
            </Button>
          )}
          <Button
            variant="secondary"
            className="bg-track"
            onClick={() => setReading(null)}
          >
            Read something else
          </Button>
        </div>
        {bad.length > 0 && ready.length > 0 && (
          <p className="text-muted-foreground text-small mt-3 text-center">
            {bad.length === 1 ? "The one" : `The ${bad.length}`} above can wait.
            {bad.length === 1 ? " It stays" : " They stay"} here until you are
            done.
          </p>
        )}
      </Panel>
      {opened?.unfinished && (
        <QuestionDialog
          start={opened.unfinished}
          onClose={() => setOpened(null)}
          onSaved={(question) => {
            onTaken([question]);
            change(opened, null);
            setOpened(null);
          }}
        />
      )}
    </div>
  );
}
