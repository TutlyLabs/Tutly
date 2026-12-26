import type { Editor } from "@tiptap/react";

import { createAutosave } from "@/lib/autosave";
import {
  type NoteNode,
  toSaved,
  withArrived,
  withAtEnd,
} from "@/lib/note-files";
import { insertBelow, replaceUpload } from "@/lib/note-editing";

/**
 * A note while it is open, and afterwards for as long as a file is still on its
 * way into it. So nothing is lost when somebody goes on to the next class.
 */
export function createNoteDraft(start: unknown) {
  let text = start;
  let editor: Editor | null = null;
  let send: (saved: unknown) => Promise<unknown> = () => Promise.resolve();
  const autosave = createAutosave((next: unknown) => send(toSaved(next)));
  const write = (next: unknown) => {
    text = next;
    autosave.change(next);
  };
  const writeNow = (next: unknown) => {
    write(next);
    void autosave.flush();
  };
  return {
    text: () => text,
    write,
    flush: autosave.flush,
    saveWith(next: typeof send) {
      send = next;
    },
    /** Returns how to leave it. */
    open(next: Editor) {
      editor = next;
      return () => {
        if (editor === next) editor = null;
      };
    },
    add(node: NoteNode) {
      if (editor) insertBelow(editor, node);
      else writeNow(withAtEnd(text, node));
    },
    /** A file has arrived. Without its place somebody took it away. */
    settle(uploadId: string, node: NoteNode) {
      if (editor) replaceUpload(editor, uploadId, node);
      else writeNow(withArrived(text, uploadId, node));
    },
  };
}

export type NoteDraft = ReturnType<typeof createNoteDraft>;
