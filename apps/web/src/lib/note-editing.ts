import type { Editor } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";

import type { NoteNode } from "@/lib/note-files";

/** Puts a block below the line one writes on, and goes on writing below it. */
export function insertBelow(editor: Editor, node: NoteNode) {
  const { schema, tr } = editor.state;
  const block = schema.nodeFromJSON(node);
  const { $to } = tr.selection;
  const isLine = $to.parent.isTextblock;
  const isEmptyLine =
    isLine &&
    $to.parent.content.size === 0 &&
    // The first thing in a list is always a line.
    $to.node(-1).canReplaceWith($to.index(-1), $to.index(-1), block.type);
  if (isEmptyLine) {
    tr.insert($to.before(), block);
  } else {
    const at = isLine ? $to.after() : $to.pos;
    const line = schema.nodes.paragraph!.create();
    tr.insert(at, [block, line]);
    tr.setSelection(TextSelection.create(tr.doc, at + block.nodeSize + 1));
  }
  editor.view.dispatch(tr.scrollIntoView());
}

/** Undo does not bring back the time when the file was still on its way. */
export function replaceUpload(
  editor: Editor,
  uploadId: string,
  node: NoteNode,
) {
  const { schema, tr, doc } = editor.state;
  const places: { from: number; to: number }[] = [];
  doc.descendants((found, from) => {
    if (found.attrs.upload === uploadId)
      places.push({ from, to: from + found.nodeSize });
  });
  if (places.length === 0) return;
  for (const { from, to } of places.reverse())
    tr.replaceWith(from, to, schema.nodeFromJSON(node));
  editor.view.dispatch(tr.setMeta("addToHistory", false));
}
