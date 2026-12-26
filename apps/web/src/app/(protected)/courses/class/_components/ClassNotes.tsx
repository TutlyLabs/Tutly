"use client";

import { useCallback, useEffect, useState } from "react";
import type { Editor as TextEditor } from "@tiptap/react";
import { Check } from "lucide-react";

import RichTextEditor from "@/components/editor/RichTextEditor";
import { usePlayer } from "@/components/player/context";
import { clickedSecond } from "@/components/tiptap-node/video-time-node/video-time-node-extension";
import type { SessionUser } from "@/lib/auth";
import { createNoteDraft } from "@/lib/note-draft";
import { MAX_NOTE_FILE } from "@/lib/note-uploads";
import { noteUploads, useSendToNote } from "@/lib/use-note-uploads";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { formatBytes } from "@tutly/utils";

import { NoteBar } from "./notes/NoteBar";

interface SavedNote {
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
  knowsTime,
}: {
  user: SessionUser;
  classId: string;
  courseId: string;
  /** The player says where it is, so a note can carry the time. */
  knowsTime: boolean;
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
      knowsTime={knowsTime}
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
  knowsTime,
  saved,
}: {
  classId: string;
  courseId: string;
  knowsTime: boolean;
  saved: SavedNote;
}) {
  const player = usePlayer();
  const [editor, setEditor] = useState<TextEditor | null>(null);
  // Left while a file was on its way, it is newer than what the server has.
  const [draft] = useState(
    () => noteUploads.draftOf(classId) ?? createNoteDraft(saved.text),
  );
  const [initial] = useState(draft.text);
  const [{ tags }] = useState(saved);
  const update = api.notes.updateNote.useMutation();
  const { mutateAsync } = update;
  const send = useSendToNote(classId, draft);

  useEffect(
    () =>
      draft.saveWith((text) =>
        mutateAsync({
          objectId: classId,
          category: "CLASS",
          description: null,
          descriptionJson: isEmpty(text) && tags.length === 0 ? null : text,
          tags,
          causedObjects: { classId, courseId },
        }),
      ),
    [draft, mutateAsync, classId, courseId, tags],
  );

  // Leaving the page or the browser tab must not lose the last words.
  useEffect(() => {
    const save = () => void draft.flush();
    const onHide = () => {
      if (document.hidden) save();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", save);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", save);
      save();
    };
  }, [draft]);

  useEffect(() => {
    if (!editor) return;
    // Until somebody taps into the text, things are added at its end.
    editor.commands.setTextSelection(editor.state.doc.content.size);
    return draft.open(editor);
  }, [draft, editor]);

  const addFiles = useCallback(
    (files: File[]) => {
      const fitting = files.filter(({ size }) => size <= MAX_NOTE_FILE);
      if (fitting.length < files.length)
        toast.check(
          `A file in a note can have up to ${formatBytes(MAX_NOTE_FILE, 0)}.`,
        );
      fitting.forEach((file) => send(file));
    },
    [send],
  );

  return (
    <div
      className="flex min-h-full flex-col"
      onClick={(event) => {
        const second = clickedSecond(event.target);
        if (second !== null) player.jumpTo(second);
      }}
    >
      <RichTextEditor
        onEditor={setEditor}
        initialValue={initial as string}
        onChange={(json) => draft.write(JSON.parse(json))}
        height="min-h-[180px]"
        compact
        className="flex-1"
        allowUpload
        onFiles={addFiles}
      />
      <p
        role="status"
        className="text-muted-foreground flex min-h-7 items-center gap-1 pb-1.5 text-[0.84375rem]"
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
            onClick={() => void draft.flush()}
            className="text-danger cursor-pointer font-semibold"
          >
            Not saved. Try again
          </button>
        )}
      </p>
      {editor && (
        <NoteBar
          editor={editor}
          knowsTime={knowsTime}
          onFiles={addFiles}
          onVoice={({ file, seconds, peaks }) => send(file, { seconds, peaks })}
        />
      )}
    </div>
  );
}
