"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import type { NoteDraft } from "@/lib/note-draft";
import {
  createNoteUploads,
  type NoteServer,
  type NoteUploadStart,
} from "@/lib/note-uploads";
import { uploadWithProgress } from "@/lib/video-upload/transfer";
import { api } from "@/trpc/react";

export const noteUploads = createNoteUploads();

const none = () => undefined;
export const useNoteUpload = (id: string | null) => {
  const read = () => (id ? noteUploads.find(id) : undefined);
  return useSyncExternalStore(noteUploads.watch, read, none);
};

export const useHasNoteUploads = () =>
  useSyncExternalStore(
    noteUploads.watch,
    () => noteUploads.list().length > 0,
    () => false,
  );

/** Belongs in the layout: a file waits for the network on any page. */
export function useNoteUploadsGoOn() {
  useEffect(() => {
    window.addEventListener("online", noteUploads.goOn);
    return () => window.removeEventListener("online", noteUploads.goOn);
  }, []);
}

/** Sends a file into the note of a class. */
export function useSendToNote(noteOf: string, draft: NoteDraft) {
  const { client } = api.useUtils();
  const server = useMemo<NoteServer>(
    () => ({
      request: async (file, options) => {
        const answer = await client.fileupload.createFileAndGetUploadUrl.mutate(
          {
            name: file.name,
            fileType: "NOTES",
            associatingId: options.noteOf,
            isPublic: options.isPublic,
            mimeType: file.type,
          },
        );
        return { fileId: answer.file.id, url: answer.signedUrl };
      },
      transfer: ({ url }, file, onProgress) =>
        uploadWithProgress(url, file, (loaded, total) =>
          onProgress(loaded / total),
        ),
      complete: async (fileId) => {
        const file = await client.fileupload.markFileUploaded.mutate({
          fileId,
        });
        return file.publicUrl;
      },
    }),
    [client],
  );
  return useCallback(
    (file: File, voice?: NoteUploadStart["voice"]) =>
      noteUploads.start({ file, voice, noteOf, draft, server }),
    [noteOf, draft, server],
  );
}
