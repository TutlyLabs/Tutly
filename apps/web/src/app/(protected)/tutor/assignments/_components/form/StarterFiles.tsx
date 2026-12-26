"use client";

import { useId, useRef, useState } from "react";
import { Eye, FileText, Lock, Plus, X } from "lucide-react";

import { templates } from "@/app/(protected)/playgrounds/templetes";
import { plural } from "@/lib/plural";
import { Button } from "@tutly/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { isTest, namesIn, readPicked, withFiles } from "./starter";
import type { StarterFile } from "./starter";

const QUIET =
  "text-muted-foreground hover:text-foreground relative flex cursor-pointer items-center gap-1.5 text-[0.84375rem] font-medium after:absolute after:-inset-2";

/** The files students start with. Tests are found by their names. */
export function StarterFiles({
  files,
  kind,
  onChange,
  onKind,
}: {
  files: StarterFile[];
  kind: string;
  onChange: (files: StarterFile[]) => void;
  onKind: (kind: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isOver, setOver] = useState(false);
  const add = async (picked: File[]) => {
    const { files: read, refused } = await readPicked(picked);
    if (read.length > 0) onChange(withFiles(files, read));
    if (refused.length > 0)
      toast.check(`Only code and text fit here: ${refused.join(", ")}`);
  };
  const noteOf = (file: StarterFile) => {
    const { tests } = namesIn([{ ...file, isHidden: false }]);
    return tests.length > 0
      ? `${plural(tests.length, "test")} found`
      : "No test found in it";
  };
  return (
    <section
      aria-labelledby={`${id}-files`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        void add([...event.dataTransfer.files]);
      }}
      className={cn(
        "rounded-xl",
        isOver && "outline-ring outline-2 outline-offset-6",
      )}
    >
      <h2 id={`${id}-files`} className="text-[0.90625rem] font-semibold">
        Starter code and tests
      </h2>
      {files.length > 0 && (
        <ul className="divide-line mt-1.5 divide-y">
          {files.map((file) => (
            <li
              key={file.path}
              className="flex min-h-11 items-center gap-2.5 py-1.5 text-[0.9375rem]"
            >
              <FileText
                aria-hidden
                className="text-muted-foreground size-4.5 shrink-0"
              />
              <span className="min-w-0 flex-1 truncate font-medium">
                {file.path.slice(1)}
              </span>
              {isTest(file) && (
                <>
                  <span className="text-muted-foreground text-small max-sm:hidden">
                    {noteOf(file)}
                  </span>
                  <button
                    type="button"
                    aria-pressed={file.isHidden}
                    title={
                      file.isHidden
                        ? "Students do not see this test"
                        : "Students can read this test"
                    }
                    onClick={() =>
                      onChange(
                        files.map((other) =>
                          other === file
                            ? { ...file, isHidden: !file.isHidden }
                            : other,
                        ),
                      )
                    }
                    className={cn(QUIET, "ml-1.5 w-18")}
                  >
                    {file.isHidden ? (
                      <Lock aria-hidden className="size-4" />
                    ) : (
                      <Eye aria-hidden className="size-4" />
                    )}
                    {file.isHidden ? "Hidden" : "Visible"}
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label={`Remove ${file.path.slice(1)}`}
                onClick={() =>
                  onChange(files.filter((other) => other !== file))
                }
                className={QUIET}
              >
                <X aria-hidden className="size-4.25" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => input.current?.click()}
        >
          <Plus />
          Add files
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          aria-label="Files to add"
          onChange={(event) => {
            const picked = [...(event.currentTarget.files ?? [])];
            // The same file can be picked again after a change.
            event.currentTarget.value = "";
            void add(picked);
          }}
        />
        {files.length > 0 && (
          <Select value={kind} onValueChange={onKind}>
            <SelectTrigger
              size="sm"
              aria-label="Kind of project"
              className="bg-soft dark:bg-soft w-auto rounded-full border-transparent px-3.5 font-semibold"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {templates.map(({ template, name }) => (
                <SelectItem key={template} value={template}>
                  {template === "static" ? "Web page" : name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {files.length === 0 && (
        <p className="text-muted-foreground text-small mt-2">
          Drop them here too. A file such as app.test.js checks every hand-in on
          its own.
        </p>
      )}
    </section>
  );
}
