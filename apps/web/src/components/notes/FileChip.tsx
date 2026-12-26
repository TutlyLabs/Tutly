"use client";

import { FileText } from "lucide-react";

import { Marked } from "@/components/saved/Marked";
import { useFileAddress } from "@/hooks/use-file-address";
import { openWhenKnown } from "@/lib/native-files";
import type { NoteFile } from "@/lib/note-files";
import { plural } from "@/lib/plural";
import { toast } from "@tutly/ui/toast";
import { cn, formatBytes } from "@tutly/utils";

export const FILE_CHIP =
  "bg-(--chip,var(--soft)) relative inline-flex h-11 max-w-full items-center gap-2.75 rounded-[13px] pr-4 pl-3.5 text-left";

/** A PDF or any other file in a note. A tap opens it. */
export function FileChip({
  file: { fileId, name, pages, size },
  asked = "",
  className,
}: {
  file: NoteFile;
  /** What was searched for. */
  asked?: string;
  className?: string;
}) {
  const address = useFileAddress(fileId);
  return (
    <button
      type="button"
      onClick={() =>
        openWhenKnown(address).catch((error: unknown) =>
          toast.failed("open the file", error),
        )
      }
      className={cn(FILE_CHIP, "group/file cursor-pointer", className)}
    >
      <FileText
        className="text-muted-foreground size-4.75 shrink-0"
        aria-hidden
      />
      <span className="min-w-0 truncate text-[0.90625rem] font-[550] underline-offset-4 group-hover/file:underline">
        <Marked text={name} asked={asked} />
      </span>
      <span className="text-muted-foreground ml-auto shrink-0 text-[0.84375rem]">
        {pages ? plural(pages, "page") : formatBytes(size)}
      </span>
    </button>
  );
}
