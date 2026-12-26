import { useMemo, useRef, useState } from "react";
import { Check, CircleAlert, FileSpreadsheet } from "lucide-react";

import { plural } from "@/lib/plural";
import { readSheet, SHEET_FILES } from "@/lib/sheet-file";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

import type { BookStudent, Column, NewMark } from "./book";
import { markText, withMarks } from "./book";
import type { Doubt, Fit, Score } from "./pasted-marks";
import { matchPasted } from "./pasted-marks";

const EXAMPLE = "26BSN001\t27\n26BSN002\t25\n26BSN003\tAb";

/** What a doubt becomes once somebody says yes to it. */
function answerTo(doubt: Doubt): (Fit & { label: string }) | null {
  if (doubt.kind === "stranger" && doubt.suggestion) {
    const { username } = doubt.suggestion;
    return { username, score: doubt.score, label: "Yes" };
  }
  if (doubt.kind === "different") {
    const { username, score } = doubt;
    return { username, score, label: `Take ${markText(score)}` };
  }
  return null;
}

/** Two columns out of a sheet. Nothing that is there is replaced by itself. */
export function PasteDialog({
  courseId,
  column: { id: columnId, outOf },
  people,
  onClose,
}: {
  courseId: string;
  column: Column;
  people: readonly {
    person: BookStudent["person"];
    score: Score | undefined;
  }[];
  onClose: () => void;
}) {
  const utils = api.useUtils();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
  // The marks from before, also while the new ones come in.
  const [known] = useState(
    () =>
      new Map(
        people.flatMap(({ person, score }): [string, Score][] =>
          score === undefined ? [] : [[person.username, score]],
        ),
      ),
  );
  const { fits, doubts } = useMemo(
    () =>
      matchPasted(
        text,
        people.map(({ person }) => person),
        known,
        outOf,
      ),
    [text, people, known, outOf],
  );
  const open = doubts.filter((doubt) => !accepted.has(doubt.text));
  const marks: Fit[] = [
    ...fits,
    ...doubts.flatMap((doubt) => {
      const answer = accepted.has(doubt.text) ? answerTo(doubt) : null;
      return answer ? [{ username: answer.username, score: answer.score }] : [];
    }),
  ];

  const write = async (wanted: readonly NewMark[]) => {
    await utils.client.marks.set.mutate({
      courseId,
      columnId,
      marks: [...wanted],
    });
    utils.marks.book.setData(
      { courseId },
      (book) => book && withMarks(book, columnId, wanted),
    );
  };
  const [isSaving, setSaving] = useState(false);
  const add = async () => {
    setSaving(true);
    try {
      await write(marks);
      const before = marks.map(({ username }) => ({
        username,
        score: known.get(username),
      }));
      toast.done(`${plural(marks.length, "mark")} added`, {
        undo: () =>
          write(before).catch((error: unknown) =>
            toast.failed("take them out again", error),
          ),
      });
      onClose();
    } catch (error) {
      toast.failed("add the marks", error);
      setSaving(false);
    }
  };
  const change = (next: string) => {
    setText(next);
    setAccepted(new Set());
  };
  const openFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const rows = await readSheet(file);
      change(rows.map((row) => row.map(String).join("\t")).join("\n"));
    } catch (error) {
      toast.failed(`read ${file.name}`, error);
    }
  };
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="sm:max-w-130"
        onInteractOutside={(event) => text && event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="pr-8">Paste from Excel</DialogTitle>
          <DialogDescription>
            Copy two columns, the roll number or the name, and the mark.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          aria-label="Roll numbers and marks"
          value={text}
          rows={6}
          placeholder={EXAMPLE}
          onChange={(event) => change(event.currentTarget.value)}
          className="field-sizing-fixed max-h-56 font-mono text-[0.875rem] leading-relaxed [tab-size:14]"
        />
        {(fits.length > 0 || doubts.length > 0) && (
          <ul
            className="divide-line -my-1 max-h-64 divide-y overflow-y-auto"
            aria-label="What was found"
          >
            <li className="flex items-center gap-3 py-2.5 text-[0.9375rem] font-[550]">
              <Check aria-hidden className="text-success size-4.5 shrink-0" />
              {marks.length === 1 ? "1 mark fits" : `${marks.length} marks fit`}
            </li>
            {open.map((doubt) => {
              const answer = answerTo(doubt);
              return (
                <li key={doubt.text} className="flex items-center gap-3 py-2.5">
                  <CircleAlert
                    aria-hidden
                    className="text-muted-foreground size-4.5 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.9375rem] font-[550]">{doubt.text}</p>
                    <p className="text-muted-foreground text-small">
                      {doubt.detail}
                    </p>
                  </div>
                  {answer && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setAccepted(new Set(accepted).add(doubt.text))
                      }
                    >
                      {answer.label}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="secondary" onClick={() => input.current?.click()}>
            <FileSpreadsheet />
            Choose a file
          </Button>
          <Button
            disabled={marks.length === 0 || isSaving}
            onClick={() => void add()}
          >
            {marks.length === 0
              ? "Add the marks"
              : `Add ${plural(marks.length, "mark")}`}
          </Button>
          <input
            ref={input}
            type="file"
            accept={SHEET_FILES}
            hidden
            aria-label="File with the marks"
            onChange={(event) => {
              const [file] = event.currentTarget.files ?? [];
              event.currentTarget.value = "";
              void openFile(file);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
