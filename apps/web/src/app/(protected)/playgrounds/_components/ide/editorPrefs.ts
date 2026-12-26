"use client";

import { useSyncExternalStore } from "react";

import { currentLook } from "@/lib/use-look";

export type CursorStyle = "line" | "block" | "underline" | "line-thin";
export type CursorBlink = "smooth" | "blink" | "expand" | "solid" | "phase";
export type RenderWS = "none" | "boundary" | "selection" | "all";
export type MinimapSide = "right" | "left";

export type EditorPrefs = {
  fontSize: number;
  fontFamily: string;
  fontLigatures: boolean;
  lineHeight: number;
  tabSize: number;
  insertSpaces: boolean;
  wordWrap: boolean;
  minimap: boolean;
  minimapSide: MinimapSide;
  minimapRenderCharacters: boolean;
  minimapScale: 1 | 2 | 3;
  lineNumbers: boolean;
  stickyScroll: boolean;
  cursorStyle: CursorStyle;
  cursorBlinking: CursorBlink;
  renderWhitespace: RenderWS;
  bracketPairColorization: boolean;
  indentGuides: boolean;
  autoClosingBrackets: boolean;
  trimTrailingWhitespaceOnSave: boolean;
  formatOnPaste: boolean;
  formatOnType: boolean;
  smoothScrolling: boolean;
  mouseWheelZoom: boolean;
};

export const DEFAULT_PREFS: EditorPrefs = {
  fontSize: 12.5,
  fontFamily:
    '"JetBrains Mono", "Fira Code", Menlo, Consolas, "Liberation Mono", monospace',
  fontLigatures: true,
  lineHeight: 1.5,
  tabSize: 2,
  insertSpaces: true,
  wordWrap: true,
  minimap: false,
  minimapSide: "right",
  minimapRenderCharacters: false,
  minimapScale: 1,
  lineNumbers: true,
  stickyScroll: true,
  cursorStyle: "line",
  cursorBlinking: "smooth",
  renderWhitespace: "selection",
  bracketPairColorization: true,
  indentGuides: true,
  autoClosingBrackets: true,
  trimTrailingWhitespaceOnSave: false,
  formatOnPaste: true,
  formatOnType: false,
  smoothScrolling: true,
  mouseWheelZoom: true,
};

/** As on a phone: nothing blinks in more colours than the language has. */
const NEW_LOOK: Partial<EditorPrefs> = {
  fontSize: 14,
  fontLigatures: false,
  bracketPairColorization: false,
};

const startingPrefs = (): EditorPrefs =>
  typeof window !== "undefined" && currentLook() === "new"
    ? { ...DEFAULT_PREFS, ...NEW_LOOK }
    : DEFAULT_PREFS;

const STORAGE_KEY = "tutly.ide.editorPrefs.v2";

let current: EditorPrefs = startingPrefs();
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) current = { ...current, ...JSON.parse(raw) };
  } catch {
    // Unreadable or corrupt stored prefs: fall back to the ones to start with.
  }
}

function notify() {
  listeners.forEach((l) => l());
}

export function getEditorPrefs(): EditorPrefs {
  return current;
}

export function setEditorPrefs(patch: Partial<EditorPrefs>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Persistence is optional (private mode / quota); in-memory prefs still apply.
  }
  notify();
}

export function resetEditorPrefs() {
  current = startingPrefs();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Persistence is optional (private mode / quota); in-memory reset still applies.
  }
  notify();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useEditorPrefs(): EditorPrefs {
  return useSyncExternalStore(subscribe, getEditorPrefs, getEditorPrefs);
}

export const FONT_FAMILIES: { label: string; value: string }[] = [
  {
    label: "JetBrains Mono",
    value:
      '"JetBrains Mono", "Fira Code", Menlo, Consolas, "Liberation Mono", monospace',
  },
  {
    label: "Fira Code",
    value: '"Fira Code", "JetBrains Mono", Menlo, Consolas, monospace',
  },
  {
    label: "Cascadia Code",
    value: '"Cascadia Code", "JetBrains Mono", Menlo, monospace',
  },
  {
    label: "System Mono",
    value: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  },
];
