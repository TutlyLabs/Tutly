"use client";

import { Eye, EyeOff, Lightbulb, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CODE_TEXT, TableView } from "@/components/exercise/boxes";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import type { Form, RowState, TestRow } from "../_lib/form";
import { readSheet, sheetToSql } from "../_lib/test-files";

const FEW = 6;
/** Longer inputs come from a file, and only slow the page down. */
const EDITABLE = 3000;

const gridOf = ({ kind }: Form) =>
  cn(
    "grid gap-x-1",
    // The answer of a query is a table and needs as much room as its tables.
    kind === "SQL"
      ? "grid-cols-[minmax(0,1fr)_3.25rem_1.875rem_1.875rem_1.875rem] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_3.875rem_1.875rem_1.875rem_1.875rem]"
      : "grid-cols-[minmax(0,1fr)_4rem_3.25rem_1.875rem_1.875rem_1.875rem] md:grid-cols-[minmax(0,1fr)_minmax(5rem,9rem)_3.875rem_1.875rem_1.875rem_1.875rem]",
  );
const TOOL =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring grid h-7.5 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2";
const CELL =
  "w-full resize-none rounded-lg bg-transparent outline-none focus-visible:bg-panel field-sizing-content max-h-48 min-h-6 -mx-1.5 px-1.5";

function Output({
  row,
  state,
  onChange,
}: {
  row: TestRow;
  state: RowState;
  onChange: (changes: Partial<TestRow>) => void;
}) {
  const shown =
    state.kind === "ready"
      ? state.output
      : state.kind === "problem" && row.isTyped
        ? row.expected
        : "";
  if (typeof shown === "object")
    return (
      <div className="max-h-40 overflow-auto">
        <TableView table={shown} />
      </div>
    );
  if (shown.length > EDITABLE)
    return (
      <pre className={cn(CODE_TEXT, "text-muted-foreground truncate")}>
        {shown.slice(0, 40)}…
      </pre>
    );
  return (
    <textarea
      rows={1}
      aria-label="Output"
      value={shown}
      placeholder={state.kind === "open" ? "…" : ""}
      spellCheck={false}
      onChange={({ target }) =>
        onChange({
          expected: target.value,
          // Emptied: the solution fills it in again.
          isTyped: target.value.trim() !== "",
        })
      }
      className={cn(CODE_TEXT, CELL, !row.isTyped && "text-muted-foreground")}
    />
  );
}

function Row({
  form,
  row,
  number,
  state,
  isNew,
  onChange,
  onDelete,
  onNext,
  onSheet,
}: {
  form: Form;
  row: TestRow;
  number: number;
  state: RowState;
  isNew: boolean;
  onChange: (changes: Partial<TestRow>) => void;
  onDelete: () => void;
  onNext: () => void;
  onSheet: (rows: { input: string; expected: string }[]) => void;
}) {
  const [showsHint, setShowsHint] = useState(row.hint !== "");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (isNew) input.current?.focus();
  }, [isNew]);

  return (
    <li
      className={cn(gridOf(form), "border-line items-center border-t py-2.25")}
    >
      {row.input.length > EDITABLE ? (
        <pre className={cn(CODE_TEXT, "line-clamp-2 break-all")}>
          {row.input.slice(0, 160)}…
        </pre>
      ) : (
        <textarea
          ref={input}
          rows={1}
          aria-label={`Input of test ${number}`}
          value={row.input}
          placeholder={
            form.kind === "SQL"
              ? "CREATE TABLE …; INSERT INTO …;\nor paste rows with a head from a sheet"
              : form.kind === "FUNCTION"
                ? form.signature?.params.map(({ name }) => name).join("\n")
                : "Input"
          }
          spellCheck={false}
          onChange={({ target }) => onChange({ input: target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              onNext();
            }
          }}
          onPaste={(event) => {
            const copied = event.clipboardData.getData("text");
            if (form.kind === "SQL") {
              const number = (row.input.match(/create table/gi) ?? []).length;
              const table = sheetToSql(copied, `table_${number + 1}`);
              if (!table) return;
              event.preventDefault();
              const before = row.input.trimEnd();
              onChange({ input: before ? `${before}\n${table}` : table });
              return;
            }
            const rows = readSheet(copied);
            if (!rows) return;
            event.preventDefault();
            onSheet(rows);
          }}
          className={cn(CODE_TEXT, CELL)}
        />
      )}
      <div
        className={cn(
          "min-w-0",
          form.kind === "SQL" && "max-md:order-last max-md:col-span-full",
        )}
      >
        <Output row={row} state={state} onChange={onChange} />
      </div>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        aria-label={`Points of test ${number}`}
        value={row.points}
        onChange={({ target }) =>
          onChange({
            points: Math.min(
              100,
              Math.max(0, Math.round(Number(target.value))),
            ),
          })
        }
        className="focus-visible:bg-panel h-7.5 w-12 [appearance:textfield] rounded-lg bg-transparent px-1.5 text-[0.90625rem] font-semibold outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        aria-pressed={row.isHidden}
        aria-label={row.isHidden ? "Hidden from students" : "Students see it"}
        title={row.isHidden ? "Hidden from students" : "Students see it"}
        onClick={() => onChange({ isHidden: !row.isHidden })}
        className={TOOL}
      >
        {row.isHidden ? (
          <EyeOff className="size-4.25" />
        ) : (
          <Eye className="size-4.25" />
        )}
      </button>
      <button
        type="button"
        aria-expanded={showsHint}
        aria-label={row.isHidden ? "Hint" : "Explanation"}
        title={row.isHidden ? "Hint, when it fails" : "Explanation"}
        onClick={() => setShowsHint((now) => !now || row.hint !== "")}
        className={cn(TOOL, row.hint && "text-foreground")}
      >
        <Lightbulb className="size-4.25" />
      </button>
      <button
        type="button"
        aria-label={`Delete test ${number}`}
        title="Delete"
        onClick={onDelete}
        className={TOOL}
      >
        <X className="size-4" />
      </button>
      {showsHint && (
        <input
          aria-label={row.isHidden ? "Hint" : "Explanation"}
          value={row.hint}
          maxLength={300}
          placeholder={
            row.isHidden
              ? "A hint for students whose code fails here"
              : "Why this is the answer"
          }
          onChange={({ target }) => onChange({ hint: target.value })}
          className="focus-visible:bg-panel text-muted-foreground text-small col-span-full -mx-1.5 mt-1 h-7.5 rounded-lg bg-transparent px-1.5 outline-none"
        />
      )}
      {state.kind === "problem" && (
        <p
          role="alert"
          className="text-danger text-small col-span-full mt-1 flex flex-wrap items-center gap-2"
        >
          {state.words}
          {state.answer !== undefined && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                onChange({ expected: state.answer!, isTyped: false })
              }
            >
              Take that
            </Button>
          )}
        </p>
      )}
    </li>
  );
}

export function TestsTable({
  form,
  states,
  newKey,
  onChange,
  onDelete,
  onNext,
  onSheet,
}: {
  form: Form;
  states: RowState[];
  /** The row that was just added gets the focus. */
  newKey: string | null;
  onChange: (key: string, changes: Partial<TestRow>) => void;
  onDelete: (key: string) => void;
  onNext: (key: string) => void;
  onSheet: (key: string, rows: { input: string; expected: string }[]) => void;
}) {
  const [isLong, setIsLong] = useState(false);
  const { tests } = form;
  // A row with a problem, or a new one, is never folded away.
  const mustShow = tests.findLastIndex(
    ({ key }, index) => key === newKey || states[index]?.kind === "problem",
  );
  const shown = isLong ? tests.length : Math.max(FEW, mustShow + 1);
  if (tests.length === 0) return null;
  return (
    <div className="mt-3">
      <div
        className={cn(
          gridOf(form),
          "text-muted-foreground pb-1 text-[0.84375rem]",
        )}
      >
        <span>{form.kind === "SQL" ? "Tables" : "Input"}</span>
        <span className={cn(form.kind === "SQL" && "max-md:hidden")}>
          Output
        </span>
        <span className="pl-1.5">Points</span>
      </div>
      <ul className="border-line border-b">
        {tests.slice(0, shown).map((row, index) => (
          <Row
            key={row.key}
            form={form}
            row={row}
            number={index + 1}
            state={states[index]!}
            isNew={row.key === newKey}
            onChange={(changes) => onChange(row.key, changes)}
            onDelete={() => onDelete(row.key)}
            onNext={() => onNext(row.key)}
            onSheet={(rows) => onSheet(row.key, rows)}
          />
        ))}
      </ul>
      {tests.length > shown && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => setIsLong(true)}
          className="mt-3 w-full"
        >
          Show all {tests.length}
        </Button>
      )}
    </div>
  );
}
