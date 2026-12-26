"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { CODE_TEXT } from "@/components/exercise/boxes";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Row, Rows } from "@tutly/ui/row";
import { cn } from "@tutly/utils";
import type { TestResult } from "@tutly/utils/code-run";

import { type Form, newTest, type TestRow } from "../_lib/form";
import { suggestInputs } from "../_lib/suggest";
import type { useTryOut } from "../_lib/use-solution";

const start = (text: string) => {
  const lines = text.split("\n").slice(0, 2);
  return lines
    .map((line) => (line.length > 18 ? `${line.slice(0, 16)} …` : line))
    .join("\n");
};

/** Inputs that are easily forgotten, with what the solution makes of them. */
export function SuggestDialog({
  form,
  tryOut,
  onAdd,
  onClose,
}: {
  form: Form;
  tryOut: ReturnType<typeof useTryOut>;
  onAdd: (tests: TestRow[]) => void;
  onClose: () => void;
}) {
  const [suggestions] = useState(() =>
    suggestInputs(
      form.kind === "FUNCTION" ? form.signature : null,
      form.tests.map(({ input }) => input),
    ),
  );
  const [results, setResults] = useState<TestResult[] | null | undefined>();
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [tried] = useState(() => tryOut);

  useEffect(() => {
    let isCurrent = true;
    if (suggestions.length === 0) return;
    tried(
      form.language,
      form.solution,
      suggestions.map(({ input }) => ({ input })),
      () => isCurrent,
    )
      .then((result) => {
        if (isCurrent)
          setResults(result?.status === "DONE" ? result.results : null);
      })
      .catch(() => isCurrent && setResults(null));
    return () => {
      isCurrent = false;
    };
    // Once, for the suggestions of this opening.
  }, []);

  const isGood = (index: number) => results?.[index]?.outcome === "RAN";
  const chosen = suggestions.flatMap((suggestion, index) =>
    isGood(index) && !left.has(index) ? [suggestion] : [],
  );
  const toggle = (index: number) =>
    setLeft((now) => {
      const next = new Set(now);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[35rem]">
        <DialogHeader>
          <DialogTitle>Suggested inputs</DialogTitle>
          <DialogDescription>
            {suggestions.length === 0
              ? "Add a test of your own first. The suggestions follow its shape."
              : results === undefined
                ? "Your solution is working out the outputs."
                : results === null
                  ? "Your solution could not be run on these."
                  : "Your solution has given the outputs already."}
          </DialogDescription>
        </DialogHeader>
        <Rows className="my-1">
          {suggestions.map(({ name, input }, index) => {
            const result = results?.[index];
            const isOn = isGood(index) && !left.has(index);
            return (
              <Row
                key={name}
                className="!py-1.75"
                lead={
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isOn}
                    aria-label={name}
                    disabled={!isGood(index)}
                    onClick={() => toggle(index)}
                    className={cn(
                      "grid size-6.5 shrink-0 cursor-pointer place-items-center rounded-full border-2 disabled:cursor-default",
                      isOn
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-input",
                    )}
                  >
                    {isOn && <Check className="size-3.75" />}
                  </button>
                }
                title={name}
                facts={
                  result && result.outcome !== "RAN"
                    ? "Your solution does not get through"
                    : undefined
                }
              >
                <pre className={cn(CODE_TEXT, "w-28 overflow-hidden sm:w-47")}>
                  {start(input) || "(nothing)"}
                </pre>
                <pre
                  className={cn(
                    CODE_TEXT,
                    "text-muted-foreground w-10 overflow-hidden sm:w-16",
                  )}
                >
                  {result?.outcome === "RAN"
                    ? start(result.stdout ?? "").trimEnd()
                    : ""}
                </pre>
              </Row>
            );
          })}
        </Rows>
        <DialogFooter className="max-sm:flex-row max-sm:*:flex-1">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={chosen.length === 0}
            onClick={() => {
              onAdd(chosen.map(({ input }) => newTest({ input })));
              onClose();
            }}
          >
            Add {chosen.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
