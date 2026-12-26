"use client";

import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
  undo,
} from "@codemirror/commands";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { EditorState, type Extension, Prec } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useImperativeHandle, useRef } from "react";

import { kindOfFile } from "./signs";

const colours = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.tagName], color: "var(--ed-key)" },
  {
    tag: [tags.string, tags.regexp, tags.attributeValue],
    color: "var(--ed-text)",
  },
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.typeName,
      tags.className,
      tags.attributeName,
      tags.propertyName,
    ],
    color: "var(--ed-call)",
  },
  {
    tag: [tags.number, tags.bool, tags.null, tags.color, tags.unit],
    color: "var(--ed-number)",
  },
  { tag: [tags.comment, tags.meta], color: "var(--ed-note)" },
]);

const theme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--foreground)",
    backgroundColor: "transparent",
    // Below 16 px an iPhone zooms into the page as soon as somebody writes.
    fontSize: "16px",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    fontWeight: "450",
    lineHeight: "1.6",
    fontVariantLigatures: "none",
    letterSpacing: "-0.03em",
  },
  ".cm-content": { padding: "4px 0 40px", caretColor: "var(--foreground)" },
  ".cm-line": { padding: "0 16px 0 8px" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    border: "none",
    color: "var(--ed-note)",
    fontSize: "0.8em",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "30px",
    padding: "2px 4px 0 0",
  },
  ".cm-activeLine": { backgroundColor: "transparent" },
  "&.cm-focused .cm-activeLine": { backgroundColor: "var(--ed-line)" },
  ".cm-cursor": { borderLeftColor: "var(--foreground)" },
  "& .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
    {
      backgroundColor: "color-mix(in srgb, var(--ed-call) 24%, transparent)",
    },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--track)",
    outline: "1px solid var(--input)",
  },
  ".cm-tooltip": {
    border: "none",
    borderRadius: "12px",
    backgroundColor: "var(--popover)",
    boxShadow: "var(--float)",
    overflow: "hidden",
  },
  ".cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--font-mono)",
    padding: "4px",
  },
  ".cm-tooltip-autocomplete > ul > li": {
    padding: "7px 10px",
    borderRadius: "8px",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--secondary)",
    color: "var(--foreground)",
  },
  ".cm-completionIcon": { display: "none" },
});

function languageOf(path: string): Extension {
  const kind = kindOfFile(path);
  if (kind === "html") return [Prec.highest(onceClosed), html()];
  if (kind === "css") return css();
  return javascript({ jsx: true, typescript: /\.[cm]?tsx?$/.test(path) });
}

const CLOSING = /<\/[\w-]+>$/;

/**
 * The editor closes a tag by itself. Whoever writes the end by hand as well
 * should not have it twice.
 */
const onceClosed = EditorView.inputHandler.of((view, from, to, typed) => {
  if (typed !== ">" || from !== to) return false;
  const { doc } = view.state;
  const line = doc.lineAt(from);
  const [end] = CLOSING.exec(`${doc.sliceString(line.from, from)}>`) ?? [];
  if (!end || doc.sliceString(from, from + end.length) !== end) return false;
  view.dispatch({
    changes: { from, to: from + end.length, insert: typed },
    selection: { anchor: from + 1 },
    userEvent: "input.type",
  });
  return true;
});

const shared: Extension[] = [
  lineNumbers(),
  highlightActiveLine(),
  history(),
  drawSelection(),
  indentOnInput(),
  bracketMatching(),
  closeBrackets(),
  autocompletion({ icons: false, maxRenderedOptions: 20 }),
  indentUnit.of("  "),
  keymap.of([
    ...closeBracketsKeymap,
    ...completionKeymap,
    ...defaultKeymap,
    ...historyKeymap,
    indentWithTab,
  ]),
  EditorView.lineWrapping,
  syntaxHighlighting(colours),
  theme,
];

export interface TouchEditorHandle {
  insert: (text: string) => void;
  undo: () => void;
}

interface Props {
  path: string;
  value: string;
  readOnly: boolean;
  onChange: (path: string, value: string) => void;
  ref?: React.Ref<TouchEditorHandle>;
}

/** Everything about one file that has to survive a look at another one. */
interface Kept {
  state: EditorState;
  scroll: number;
}

/** For fingers: selecting, the keyboard and suggestions as phones do them. */
export default function TouchEditor({
  path,
  value,
  readOnly,
  onChange,
  ref,
}: Props) {
  const place = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const kept = useRef(new Map<string, Kept>());
  /** Written here, and not back yet as `value`. */
  const onTheWay = useRef<string[]>([]);
  const write = useRef(onChange);
  useEffect(() => {
    write.current = onChange;
  });

  useEffect(() => {
    const editor = new EditorView({ parent: place.current! });
    view.current = editor;
    return () => editor.destroy();
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const files = kept.current;
    const name = `${path}:${readOnly}`;
    const known = files.get(name);
    onTheWay.current = [];
    editor.setState(
      known?.state ??
        EditorState.create({
          doc: value,
          extensions: [
            shared,
            languageOf(path),
            EditorState.readOnly.of(readOnly),
            EditorView.contentAttributes.of({
              "aria-label": path,
              autocapitalize: "off",
              autocorrect: "off",
              spellcheck: "false",
            }),
            EditorView.updateListener.of(({ docChanged, state }) => {
              if (!docChanged) return;
              const text = state.doc.toString();
              if (onTheWay.current.at(-1) === text) return;
              onTheWay.current.push(text);
              write.current(path, text);
            }),
          ],
        }),
    );
    editor.scrollDOM.scrollTop = known?.scroll ?? 0;
    return () => {
      const { state, scrollDOM } = editor;
      files.set(name, { state, scroll: scrollDOM.scrollTop });
    };
    // Its text is taken over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, readOnly]);

  // What was written here may come back late, and must not take away the
  // letters typed since.
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const own = onTheWay.current.indexOf(value);
    if (own >= 0) {
      onTheWay.current.splice(0, own + 1);
      return;
    }
    if (editor.state.doc.toString() === value) return;
    onTheWay.current = [value];
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
    });
    onTheWay.current = [];
  }, [value, path]);

  useImperativeHandle(ref, () => ({
    insert: (text) => {
      const editor = view.current;
      if (!editor || editor.state.readOnly) return;
      editor.dispatch(editor.state.replaceSelection(text), {
        userEvent: "input.type",
        scrollIntoView: true,
        // Undo takes back one sign, not the words before it as well.
        annotations: isolateHistory.of("full"),
      });
      editor.focus();
    },
    undo: () => {
      if (view.current) undo(view.current);
    },
  }));

  return <div ref={place} className="h-full min-h-0" />;
}
