"use client";

import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completeAnyWord,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  type LanguageSupport,
} from "@codemirror/language";
import {
  Annotation,
  Compartment,
  EditorSelection,
  EditorState,
  Prec,
  StateEffect,
  StateField,
  type Extension,
  type Transaction,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
  WidgetType,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useImperativeHandle, useRef } from "react";

import type { Language } from "@tutly/utils/code-run";

import type { Explained } from "./explain";

const SUPPORT: Record<Language, () => Promise<LanguageSupport>> = {
  c: () => import("@codemirror/lang-cpp").then(({ cpp }) => cpp()),
  cpp: () => import("@codemirror/lang-cpp").then(({ cpp }) => cpp()),
  java: () => import("@codemirror/lang-java").then(({ java }) => java()),
  python: () =>
    import("@codemirror/lang-python").then(({ python }) => python()),
  javascript: () =>
    import("@codemirror/lang-javascript").then(({ javascript }) =>
      javascript(),
    ),
  go: () => import("@codemirror/lang-go").then(({ go }) => go()),
  sql: () =>
    import("@codemirror/lang-sql").then(({ sql, SQLite }) =>
      sql({ dialect: SQLite, upperCaseKeywords: true }),
    ),
};

const colours = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.modifier, tags.operatorKeyword],
    color: "var(--ed-key)",
  },
  {
    tag: [tags.string, tags.character, tags.regexp],
    color: "var(--ed-text)",
  },
  {
    tag: [
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
      tags.standard(tags.name),
      tags.typeName,
      tags.className,
    ],
    color: "var(--ed-call)",
  },
  {
    tag: [tags.number, tags.bool, tags.null],
    color: "var(--ed-number)",
  },
  { tag: tags.comment, color: "var(--ed-note)" },
]);

const theme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--foreground)",
    backgroundColor: "transparent",
    fontSize: "var(--code-size)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    fontWeight: "450",
    lineHeight: "1.72",
    // >= has to look like the two signs that were typed.
    fontVariantLigatures: "none",
  },
  ".cm-content": { padding: "6px 0 40px", caretColor: "var(--foreground)" },
  ".cm-line": { padding: "0 20px 0 12px" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    border: "none",
    color: "var(--ed-note)",
    fontSize: "0.9em",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "38px",
    padding: "0 8px 0 0",
  },
  ".cm-activeLine, .cm-activeLineGutter": {
    backgroundColor: "var(--ed-line)",
  },
  ".cm-activeLineGutter": { color: "var(--foreground)" },
  "&:not(.cm-focused) .cm-activeLine, &:not(.cm-focused) .cm-activeLineGutter":
    { backgroundColor: "transparent" },
  ".cm-cursor": { borderLeftColor: "var(--foreground)" },
  "& .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
    {
      backgroundColor: "color-mix(in srgb, var(--ed-call) 24%, transparent)",
    },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--track)",
    outline: "1px solid var(--input)",
  },
  ".cm-placeholder": {
    color: "var(--muted-foreground)",
    fontFamily: "var(--font-sans)",
    whiteSpace: "normal",
  },
  ".cm-bad": {
    textDecoration: "underline wavy var(--danger) 1.2px",
    textUnderlineOffset: "5px",
  },
  ".cm-says": {
    marginLeft: "26px",
    color: "var(--danger)",
    fontFamily: "var(--font-sans)",
    fontWeight: "500",
    fontSize: "0.93em",
    whiteSpace: "normal",
  },
  "@media (max-width: 767px)": {
    // A little less than the line, or what follows begins a new one.
    ".cm-says": {
      display: "inline-block",
      width: "calc(100% - 8px)",
      marginLeft: "0",
    },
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
    padding: "3px 10px",
    borderRadius: "8px",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--secondary)",
    color: "var(--foreground)",
  },
  ".cm-completionIcon": { display: "none" },
});

class Says extends WidgetType {
  constructor(private readonly words: string) {
    super();
  }
  override eq(other: Says) {
    return other.words === this.words;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-says";
    span.textContent = this.words;
    return span;
  }
}

/** Put in by the page, so the page need not hear of it. */
const fromPage = Annotation.define<boolean>();

const setMarks = StateEffect.define<Explained[]>();

/** The words beside a broken line go away as soon as somebody writes. */
const marks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(now, transaction) {
    for (const effect of transaction.effects) {
      if (!effect.is(setMarks)) continue;
      const { doc } = transaction.state;
      const seen = new Set<number>();
      const ranges = effect.value.flatMap(({ line: number, short }) => {
        const line = doc.line(Math.min(Math.max(number, 1), doc.lines));
        if (seen.has(line.number)) return [];
        seen.add(line.number);
        const start = line.from + (/^\s*/.exec(line.text)?.[0].length ?? 0);
        return [
          ...(start < line.to
            ? [Decoration.mark({ class: "cm-bad" }).range(start, line.to)]
            : []),
          Decoration.widget({ widget: new Says(short), side: 1 }).range(
            line.to,
          ),
        ];
      });
      return Decoration.set(ranges, true);
    }
    return transaction.docChanged ? Decoration.none : now;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** More than anybody types at once: from the clipboard, however it came. */
const PASTE_LENGTH = 40;

const insertedText = (transaction: Transaction) => {
  let text = "";
  transaction.changes.iterChanges((_a, _b, _c, _d, inserted) => {
    text += inserted.toString();
  });
  return text;
};

const isPaste = (transaction: Transaction, text: string) =>
  transaction.isUserEvent("input.paste") ||
  transaction.isUserEvent("input.drop") ||
  (transaction.isUserEvent("input.type") && text.length >= PASTE_LENGTH);

/** What was copied in an editor of this page may always be put in again. */
let ownClipboard = "";

const same = (text: string) => text.replace(/\s+/g, " ").trim();

function watchPaste(settings: {
  current: Pick<CodeEditorProps, "noPaste" | "onPaste">;
}): Extension {
  const remember = (_event: Event, view: EditorView) => {
    const { from, to } = view.state.selection.main;
    ownClipboard = view.state.sliceDoc(from, to);
    return false;
  };
  return [
    EditorView.domEventHandlers({ copy: remember, cut: remember }),
    EditorState.transactionFilter.of((transaction) => {
      if (!transaction.docChanged) return transaction;
      const text = insertedText(transaction);
      if (!text.trim() || !isPaste(transaction, text)) return transaction;
      if (same(text) === same(ownClipboard)) return transaction;
      const isBlocked = settings.current.noPaste === true;
      settings.current.onPaste?.({ length: text.length, isBlocked });
      return isBlocked ? [] : transaction;
    }),
  ];
}

export interface CodeEditorHandle {
  insert: (text: string) => void;
  focus: () => void;
}

export interface CodeEditorProps {
  language: Language;
  value: string;
  onChange?: (value: string) => void;
  label: string;
  marks?: Explained[];
  /** Pixels. */
  size?: number;
  readOnly?: boolean;
  /** Long lines go on below. To read, scrolling sideways is easier. */
  wraps?: boolean;
  /** One grey line while it is empty. */
  hint?: string;
  /** Text copied in this editor stays allowed. */
  noPaste?: boolean;
  onPaste?: (paste: { length: number; isBlocked: boolean }) => void;
  onRun?: () => void;
  onHandIn?: () => void;
  ref?: React.Ref<CodeEditorHandle>;
}

export default function CodeEditor(props: CodeEditorProps) {
  const { language, value, label, size = 14.5, readOnly = false, ref } = props;
  const place = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const settings = useRef(props);
  useEffect(() => {
    settings.current = props;
  });
  /** Written here, and not back yet as `value`. */
  const onTheWay = useRef<string[]>([]);
  const parts = useRef({
    language: new Compartment(),
    readOnly: new Compartment(),
    hint: new Compartment(),
  });

  useEffect(() => {
    const press = (key: "onRun" | "onHandIn") => () => {
      const action = settings.current[key];
      action?.();
      return action !== undefined;
    };
    const { language, readOnly, hint } = parts.current;
    const editor = new EditorView({
      parent: place.current!,
      state: EditorState.create({
        doc: settings.current.value,
        extensions: [
          Prec.highest(
            keymap.of([
              { key: "Mod-Enter", run: press("onRun") },
              { key: "Mod-Shift-Enter", run: press("onHandIn") },
            ]),
          ),
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion({ icons: false, maxRenderedOptions: 30 }),
          EditorState.languageData.of(() => [
            { autocomplete: completeAnyWord },
          ]),
          EditorState.allowMultipleSelections.of(true),
          keymap.of([
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          settings.current.wraps === false ? [] : EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            "aria-label": settings.current.label,
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false",
          }),
          EditorView.updateListener.of((update) => {
            if (
              !update.docChanged ||
              update.transactions.some((item) => item.annotation(fromPage))
            )
              return;
            const text = update.state.doc.toString();
            onTheWay.current.push(text);
            settings.current.onChange?.(text);
          }),
          watchPaste(settings),
          syntaxHighlighting(colours),
          marks,
          theme,
          language.of([]),
          readOnly.of([]),
          hint.of([]),
        ],
      }),
    });
    view.current = editor;
    return () => editor.destroy();
  }, []);

  useEffect(() => {
    let isCurrent = true;
    void SUPPORT[language]().then((support) => {
      if (!isCurrent) return;
      view.current?.dispatch({
        effects: parts.current.language.reconfigure([
          support,
          indentUnit.of(language === "go" ? "\t" : "    "),
        ]),
      });
    });
    return () => {
      isCurrent = false;
    };
  }, [language]);

  // Another language, a reset or a loaded draft. What was written here may come
  // back late, and must not take away the letters typed since.
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const own = onTheWay.current.indexOf(value);
    if (own >= 0) {
      onTheWay.current.splice(0, own + 1);
      return;
    }
    onTheWay.current = [];
    if (editor.state.doc.toString() === value) return;
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: value },
      selection: EditorSelection.cursor(0),
      annotations: fromPage.of(true),
    });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({
      effects: setMarks.of(props.marks ?? []),
    });
  }, [props.marks]);

  useEffect(() => {
    view.current?.dispatch({
      effects: parts.current.readOnly.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  const { hint } = props;
  useEffect(() => {
    view.current?.dispatch({
      effects: parts.current.hint.reconfigure(hint ? placeholder(hint) : []),
    });
  }, [hint]);

  useImperativeHandle(ref, () => ({
    insert: (text) => {
      const editor = view.current;
      if (!editor) return;
      editor.dispatch(editor.state.replaceSelection(text), {
        userEvent: "input.sign",
        scrollIntoView: true,
      });
      editor.focus();
    },
    focus: () => view.current?.focus(),
  }));

  return (
    <div
      ref={place}
      aria-label={label}
      className="h-full min-h-0"
      style={{ "--code-size": `${size}px` } as React.CSSProperties}
    />
  );
}
