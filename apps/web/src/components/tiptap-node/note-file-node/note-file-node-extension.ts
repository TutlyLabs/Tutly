import { mergeAttributes, Node, ReactNodeViewRenderer } from "@tiptap/react";

import { readNoteFile } from "@/lib/note-files";

import { NoteFileView } from "./NoteFileView";

const ATTRIBUTE = "data-note-file";

const parse = (json: string | null) => {
  try {
    return readNoteFile(JSON.parse(json ?? "null"));
  } catch {
    return null;
  }
};

/** A voice note or a file. `upload` keeps its place while it is on its way. */
export const NoteFileBlock = Node.create<{ canPaste: boolean }>({
  name: "noteFile",
  group: "block",
  atom: true,
  draggable: true,

  addOptions: () => ({ canPaste: false }),
  addAttributes() {
    return {
      file: {
        default: null,
        parseHTML: (element) => parse(element.getAttribute(ATTRIBUTE)),
        renderHTML: ({ file }) => ({ [ATTRIBUTE]: JSON.stringify(file) }),
      },
      upload: { default: null, rendered: false },
    };
  },
  parseHTML() {
    // Only its owner can open it, so it stays out of other texts.
    return this.options.canPaste ? [{ tag: `div[${ATTRIBUTE}]` }] : [];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes)];
  },
  renderText: ({ node }) => readNoteFile(node.attrs.file)?.name ?? "",
  addNodeView: () => ReactNodeViewRenderer(NoteFileView),
});
