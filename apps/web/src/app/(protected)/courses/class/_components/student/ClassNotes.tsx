"use client";

import { useEffect, useRef, useState } from "react";
import { FileType } from "@tutly/db/browser";
import { Check, Plus, X } from "lucide-react";

import RichTextEditor from "@/components/editor/RichTextEditor";
import type { SessionUser } from "@/lib/auth";
import { createAutosave } from "@/lib/autosave";
import { api } from "@/trpc/react";
import { Input } from "@tutly/ui/input";
import { Skeleton } from "@tutly/ui/skeleton";

interface Draft {
  text: unknown;
  tags: string[];
}

/** An editor that was emptied still sends an empty paragraph. */
const isEmpty = (text: unknown) => {
  const json = JSON.stringify(text ?? "");
  return !/"text":|"src":/.test(json);
};

export default function ClassNotes({
  user,
  classId,
  courseId,
}: {
  user: SessionUser;
  classId: string;
  courseId: string;
}) {
  // The editor reads its text once, so an old copy would overwrite the note.
  const {
    data: note,
    isError,
    refetch,
  } = api.notes.getNote.useQuery(
    { userId: user.id, objectId: classId },
    { gcTime: 0, refetchOnWindowFocus: false },
  );
  if (isError) {
    return (
      <p className="text-muted-foreground">
        Your notes could not load.{" "}
        <button
          type="button"
          onClick={() => void refetch()}
          className="text-foreground cursor-pointer font-semibold underline underline-offset-4"
        >
          Try again
        </button>
      </p>
    );
  }
  if (note === undefined) return <Skeleton className="h-60 rounded-xl" />;
  return (
    <Editor
      classId={classId}
      courseId={courseId}
      saved={{
        text: note?.descriptionJson ?? note?.description ?? "",
        tags: note?.tags ?? [],
      }}
    />
  );
}

function Editor({
  classId,
  courseId,
  saved,
}: {
  classId: string;
  courseId: string;
  saved: Draft;
}) {
  const [initial] = useState(saved.text);
  const [tags, setTags] = useState(saved.tags);
  const [adding, setAdding] = useState(false);
  const draft = useRef<Draft>(saved);
  const update = api.notes.updateNote.useMutation();
  const { mutateAsync } = update;
  const [autosave] = useState(() =>
    createAutosave(({ text, tags }: Draft) =>
      mutateAsync({
        objectId: classId,
        category: "CLASS",
        description: null,
        descriptionJson: isEmpty(text) && tags.length === 0 ? null : text,
        tags,
        causedObjects: { classId, courseId },
      }),
    ),
  );
  const change = (next: Partial<Draft>) => {
    draft.current = { ...draft.current, ...next };
    autosave.change(draft.current);
  };

  // Leaving the page or the browser tab must not lose the last words.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) void autosave.flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void autosave.flush();
    };
  }, [autosave]);

  const changeTags = (next: string[]) => {
    setTags(next);
    change({ tags: next });
  };

  return (
    <div className="flex min-h-full flex-col">
      <RichTextEditor
        initialValue={initial as string}
        onChange={(json) => change({ text: json ? JSON.parse(json) : null })}
        height="min-h-[180px]"
        compact
        className="flex-1"
        allowUpload
        fileUploadOptions={{
          fileType: FileType.NOTES,
          associatingId: classId,
          allowedExtensions: ["jpeg", "jpg", "png", "gif", "svg", "webp"],
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className="bg-track rounded-chip inline-flex h-7 items-center gap-1 pr-1 pl-2.25 text-[0.8125rem] font-[550]"
          >
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => changeTags(tags.filter((t) => t !== tag))}
              className="text-muted-foreground hover:text-foreground grid size-5 cursor-pointer place-items-center rounded-full"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        {adding ? (
          <Input
            autoFocus
            aria-label="New tag"
            placeholder="Tag, then Enter"
            className="h-8 w-36"
            onBlur={() => setAdding(false)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setAdding(false);
              if (event.key !== "Enter") return;
              const tag = event.currentTarget.value.trim();
              if (tag && !tags.includes(tag)) changeTags([...tags, tag]);
              setAdding(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="text-muted-foreground hover:text-foreground inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-1.5 text-[0.8125rem] font-medium"
          >
            <Plus className="size-3.5" aria-hidden />
            Tag
          </button>
        )}
        <span
          role="status"
          className="text-muted-foreground ml-auto inline-flex items-center gap-1 text-[0.84375rem]"
        >
          {update.isPending && "Saving"}
          {update.isSuccess && (
            <>
              <Check className="size-3.75" aria-hidden />
              Saved
            </>
          )}
          {update.isError && (
            <button
              type="button"
              onClick={() => void autosave.flush()}
              className="text-danger cursor-pointer font-semibold"
            >
              Not saved. Try again
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
