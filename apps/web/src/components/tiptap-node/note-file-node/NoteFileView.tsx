"use client";

import { useEffect } from "react";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";

import { FileChip } from "@/components/notes/FileChip";
import { UploadChip } from "@/components/notes/UploadChip";
import { VoiceChip } from "@/components/notes/VoiceChip";
import { replaceUpload } from "@/lib/note-editing";
import { readNoteFile } from "@/lib/note-files";
import { noteUploads, useNoteUpload } from "@/lib/use-note-uploads";
import { cn } from "@tutly/utils";

export function NoteFileView({
  node,
  editor,
  selected,
  deleteNode,
}: NodeViewProps) {
  const file = readNoteFile(node.attrs.file);
  const id = node.attrs.upload as string | null;
  const upload = useNoteUpload(id);

  // Undo brought its place back after the file had arrived.
  useEffect(() => {
    if (!id || upload) return;
    const arrived = noteUploads.arrived(id);
    if (arrived) replaceUpload(editor, id, arrived);
  }, [editor, id, upload]);

  const width = editor.isEditable ? "w-full" : "";
  return (
    <NodeViewWrapper
      contentEditable={false}
      className={cn(
        "my-1.5 rounded-[14px]",
        selected && editor.isEditable && "ring-foreground ring-2",
      )}
    >
      {file ? (
        file.kind === "VOICE" ? (
          <VoiceChip file={file} canMove />
        ) : (
          <FileChip file={file} className={width} />
        )
      ) : upload ? (
        <UploadChip upload={upload} onRemove={deleteNode} />
      ) : null}
    </NodeViewWrapper>
  );
}
