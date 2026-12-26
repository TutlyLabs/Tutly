"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";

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

import { newTest, type TestRow } from "../_lib/form";
import { type PairedTests, readTestFiles } from "../_lib/test-files";

const FEW = 5;
const start = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 26 ? `${line.slice(0, 24)} …` : line;
};

/** Shows what belongs together before anything is added. */
export function FilesDialog({
  onAdd,
  onClose,
}: {
  onAdd: (tests: TestRow[]) => void;
  onClose: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<PairedTests | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const read = async (files: File[]) => {
    if (files.length === 0) return;
    setProblem(null);
    try {
      const pairs = await readTestFiles(files);
      setFound(pairs);
      if (pairs.tests.length === 0)
        setProblem(
          "No pair of input and output was found. Names such as 1.in and 1.out, or input1.txt and output1.txt, are understood.",
        );
    } catch (error) {
      setFound(null);
      setProblem(
        error instanceof Error && error.message.startsWith("These tests")
          ? error.message
          : "This file could not be read.",
      );
    }
  };

  const tests = found?.tests ?? [];
  const left = found?.left ?? [];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[35rem]">
        <DialogHeader>
          <DialogTitle>Tests from files</DialogTitle>
          <DialogDescription>
            A zip, or the files themselves: an input and an output for each
            test. Rows from a sheet can also be pasted straight into the table.
          </DialogDescription>
        </DialogHeader>
        <button
          type="button"
          onClick={() => picker.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void read([...event.dataTransfer.files]);
          }}
          className="bg-panel hover:bg-soft focus-visible:outline-foreground flex cursor-pointer flex-col items-center gap-2 rounded-2xl px-4 py-7 outline-2 -outline-offset-2 outline-transparent"
        >
          <Upload className="text-muted-foreground size-5.5" />
          <span className="font-semibold">Choose files</span>
          <span className="text-muted-foreground text-small max-sm:hidden">
            or drop them here
          </span>
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept=".zip,.txt,.in,.out,.ans,.dat,text/plain"
          onChange={({ target }) => {
            void read([...(target.files ?? [])]);
            target.value = "";
          }}
        />
        {problem && (
          <p role="alert" className="text-danger text-small">
            {problem}
          </p>
        )}
        {tests.length > 0 && (
          <>
            <Rows>
              {tests.slice(0, FEW).map(({ name, input, expected }) => (
                <Row key={name} title={name} className="!py-2">
                  <pre className={`${CODE_TEXT} max-w-40 truncate`}>
                    {start(input)}
                  </pre>
                  <pre
                    className={`${CODE_TEXT} text-muted-foreground max-w-20 truncate`}
                  >
                    {start(expected)}
                  </pre>
                </Row>
              ))}
            </Rows>
            {tests.length > FEW && (
              <p className="text-muted-foreground text-small">
                and {tests.length - FEW} more
              </p>
            )}
          </>
        )}
        {left.length > 0 && tests.length > 0 && (
          <p className="text-muted-foreground text-small">
            Left out, because the other half is missing:{" "}
            {left.slice(0, 5).join(", ")}
            {left.length > 5 && ` and ${left.length - 5} more`}
          </p>
        )}
        <DialogFooter className="max-sm:flex-row max-sm:*:flex-1">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={tests.length === 0}
            onClick={() => {
              onAdd(
                tests.map(({ input, expected }) =>
                  newTest({
                    input,
                    expected: expected.trimEnd(),
                    isTyped: true,
                  }),
                ),
              );
              onClose();
            }}
          >
            Add {tests.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
