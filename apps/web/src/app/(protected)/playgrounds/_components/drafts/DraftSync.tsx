"use client";

import { useSandpack } from "@codesandbox/sandpack-react";
import { useEffect, useRef } from "react";

import type { EditorFiles } from "@/lib/drafts/files";
import type { DraftFiles } from "@/lib/drafts/keeper";
import { addedByEditor, draftOf } from "@/lib/drafts/files";

import { useIDE } from "../ide/ideStore";
import { useDraft } from "./DraftProvider";

/** Goes inside the editor and hands every change to the draft. */
export function DraftSync() {
  const draft = useDraft();
  const { files } = useSandpack().sandpack;
  const { notifyDelete } = useIDE();
  const last = useRef<{
    given: EditorFiles;
    files: EditorFiles;
    added: DraftFiles;
  } | null>(null);

  const given = draft?.given;
  useEffect(() => {
    if (!draft || !given) return;
    const before = last.current;
    if (before?.given === given) {
      before.files = files;
      draft.keeper.change(draftOf(files, draft.canWrite, before.added));
      return;
    }
    // The editor shows what it was given one step later.
    if (before?.files === files) return;
    last.current = { given, files, added: addedByEditor(files, given) };
    for (const path of Object.keys(before?.files ?? {}))
      if (!(path in files)) notifyDelete(path);
    // Only new files matter; the rest does not change while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, given]);

  return null;
}
