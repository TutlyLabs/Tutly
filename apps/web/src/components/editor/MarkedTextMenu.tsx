"use client";

import { type Editor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { TextSelection } from "@tiptap/pm/state";
import { Bold, Code, Heading, Italic, List } from "lucide-react";

import { useIsMobile } from "@tutly/hooks";
import { cn } from "@tutly/utils";

/** Several lines become one block of code, words within a line stay in it. */
function toggleCode(editor: Editor) {
  const { state, view } = editor;
  const { $from, $to, from, to } = state.selection;
  if (editor.isActive("codeBlock"))
    return void editor.chain().focus().toggleCodeBlock().run();
  const isWithinLine =
    $from.sameParent($to) && to - from < $from.parent.content.size;
  if (isWithinLine) return void editor.chain().focus().toggleCode().run();
  const range = $from.blockRange($to);
  if (!range) return;
  const text = state.doc.textBetween(range.start, range.end, "\n");
  const { codeBlock } = state.schema.nodes;
  const block = codeBlock!.create(null, text ? state.schema.text(text) : null);
  const tr = state.tr.replaceRangeWith(range.start, range.end, block);
  const end = tr.mapping.map(range.end) - 1;
  tr.setSelection(TextSelection.near(tr.doc.resolve(end), -1));
  view.dispatch(tr);
  view.focus();
}

const TOOLS = [
  {
    name: "bold",
    label: "Bold",
    Icon: Bold,
    run: (editor: Editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    name: "italic",
    label: "Italic",
    Icon: Italic,
    run: (editor: Editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    name: "heading",
    label: "Heading",
    Icon: Heading,
    run: (editor: Editor) =>
      editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    name: "bulletList",
    label: "List",
    Icon: List,
    run: (editor: Editor) => editor.chain().focus().toggleBulletList().run(),
  },
  { name: "code", label: "Code", Icon: Code, run: toggleCode },
];

/** Shows up when text is marked, and not before. */
export function MarkedTextMenu({ editor }: { editor: Editor }) {
  // A phone puts its own menu above the marked text.
  const isPhone = useIsMobile();
  const active = useEditorState({
    editor,
    selector: ({ editor: now }) =>
      TOOLS.filter(
        ({ name }) =>
          now.isActive(name) || (name === "code" && now.isActive("codeBlock")),
      )
        .map(({ name }) => name)
        .join(),
  }).split(",");
  return (
    <BubbleMenu
      editor={editor}
      appendTo={() => document.body}
      shouldShow={({ state, view }) =>
        state.selection instanceof TextSelection &&
        !state.selection.empty &&
        view.hasFocus()
      }
      options={{
        strategy: "fixed",
        placement: isPhone ? "bottom" : "top",
        offset: isPhone ? 14 : 8,
        shift: { padding: 8 },
      }}
      className="bg-raised dark:bg-track z-50 flex gap-0.5 rounded-full p-1 shadow-[0_4px_16px_#00000024,0_0_0_1px_#0000000f]"
    >
      {TOOLS.map(({ name, label, Icon, run }) => (
        <button
          key={name}
          type="button"
          aria-label={label}
          aria-pressed={active.includes(name)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => run(editor)}
          className={cn(
            "grid size-9 cursor-pointer place-items-center rounded-full",
            active.includes(name)
              ? "bg-primary text-primary-foreground"
              : "hover:bg-soft",
          )}
        >
          <Icon className="size-4.25" aria-hidden />
        </button>
      ))}
    </BubbleMenu>
  );
}
