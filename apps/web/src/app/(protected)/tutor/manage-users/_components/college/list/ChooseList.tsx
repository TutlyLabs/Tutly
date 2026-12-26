"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";

import { loadWithRetry } from "@/lib/load-with-retry";
import { Button } from "@tutly/ui/button";
import { Label } from "@tutly/ui/label";
import { Panel } from "@tutly/ui/panel";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { addOneHref } from "../hrefs";
import { cellsOfText, readList, type List } from "./read-list";

export interface Source {
  /** The name of the file, or nothing for a pasted list. */
  file: string | null;
  list: List;
}

const FILES = ".xlsx,.xls,.ods,.csv,.tsv,.txt";
const EXAMPLE =
  "24DIT05540, Divya S, divya.s@college.edu\n24DIT05541, Priyanka R, priyanka.r@college.edu";

async function readSheet(file: File) {
  const { read, utils } = await loadWithRetry(() => import("xlsx"));
  const book = read(await file.arrayBuffer(), { raw: true });
  const sheet = book.Sheets[book.SheetNames[0] ?? ""];
  return sheet
    ? utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true })
    : [];
}

/** The list as it is: pasted from any sheet, or as a file. */
export function ChooseList({
  courseId,
  onChosen,
}: {
  courseId: string | undefined;
  onChosen: (source: Source) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [isOver, setOver] = useState(false);

  const take = (list: List | null, file: string | null) => {
    if (list) onChosen({ list, file });
    else toast.check("There are no people in it");
  };
  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      take(readList(await readSheet(file)), file.name);
    } catch (error) {
      toast.failed(`read ${file.name}`, error);
    }
  };
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          if (event.dataTransfer.files.length === 0) return;
          event.preventDefault();
          setOver(false);
          void open(event.dataTransfer.files[0]);
        }}
        className={cn(
          "min-w-0 rounded-xl",
          isOver && "outline-ring outline-2 outline-offset-6",
        )}
      >
        <Label htmlFor={`${id}-list`}>Your list</Label>
        <Textarea
          id={`${id}-list`}
          value={text}
          rows={9}
          placeholder={EXAMPLE}
          onChange={(event) => setText(event.currentTarget.value)}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text/plain");
            const list = readList(cellsOfText(pasted));
            // A whole list, not a word that belongs to what is being typed.
            if (text.trim() || !list || list.rows.length < 2) return;
            event.preventDefault();
            onChosen({ list, file: null });
          }}
          className="mt-2 min-h-56 font-mono text-[0.875rem] leading-relaxed"
        />
        <p className="text-muted-foreground text-small mt-1.5">
          Copy it from any sheet: roll number, name and email, in any order.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button
            type="button"
            disabled={!text.trim()}
            onClick={() => take(readList(cellsOfText(text)), null)}
          >
            Next
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => input.current?.click()}
          >
            <FileSpreadsheet />
            Choose a file
          </Button>
          <input
            ref={input}
            type="file"
            accept={FILES}
            hidden
            aria-label="File with the list"
            onChange={(event) => {
              const [file] = event.currentTarget.files ?? [];
              event.currentTarget.value = "";
              void open(file);
            }}
          />
        </div>
      </div>
      <aside className="max-lg:mt-8">
        <Panel title="Only one person?">
          <p className="text-muted-foreground text-[0.90625rem]">
            A mentor or a late student is faster without a list.
          </p>
          <Button asChild variant="secondary" className="mt-3.5 w-full">
            <Link href={addOneHref(courseId)}>Add one person</Link>
          </Button>
        </Panel>
      </aside>
    </div>
  );
}
