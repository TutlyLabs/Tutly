"use client";

import { FileText, X } from "lucide-react";

import type { NoteUpload } from "@/lib/note-uploads";
import { noteUploads } from "@/lib/use-note-uploads";
import { Progress } from "@tutly/ui/progress";
import { cn } from "@tutly/utils";

import { FILE_CHIP } from "./FileChip";

/** A file on its way into the note. One can write on meanwhile. */
export function UploadChip({
  upload: { id, name, percent, preview, state },
  onRemove,
}: {
  upload: NoteUpload;
  onRemove: () => void;
}) {
  const words =
    state === "WAITING"
      ? "Goes up later"
      : state === "FAILED"
        ? "Did not go up"
        : `${percent}%`;
  return (
    <span className="block">
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="mb-1.5 opacity-60" />
      )}
      <span className={cn(FILE_CHIP, "w-full")}>
        <FileText
          className="text-muted-foreground size-4.75 shrink-0"
          aria-hidden
        />
        <span
          className={cn(
            "flex min-w-0 flex-1 gap-2.75",
            // Beside a button there is no room for both in one line.
            state === "FAILED" && "flex-col gap-0 leading-[1.2]",
          )}
        >
          <span className="min-w-0 truncate text-[0.90625rem] font-[550]">
            {name}
          </span>
          <span
            className={cn(
              "shrink-0 text-[0.84375rem] tabular-nums",
              state === "FAILED"
                ? "text-danger"
                : "text-muted-foreground ml-auto",
            )}
          >
            {words}
          </span>
        </span>
        {state === "FAILED" && (
          <button
            type="button"
            onClick={() => void noteUploads.retry(id)}
            className="shrink-0 cursor-pointer text-[0.84375rem] font-semibold underline underline-offset-4"
          >
            Try again
          </button>
        )}
        {state !== "RUNNING" && (
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => {
              noteUploads.forget(id);
              onRemove();
            }}
            className="text-muted-foreground hover:text-foreground relative -mr-1.5 grid size-6 shrink-0 cursor-pointer place-items-center after:absolute after:-inset-2"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
        {state === "RUNNING" && (
          <Progress
            value={percent}
            max={100}
            label={`Uploading ${name}`}
            className="absolute inset-x-3.5 bottom-1.25 h-0.75 bg-transparent"
          />
        )}
      </span>
    </span>
  );
}
