import { failureWords } from "./failure-words";

const SHORT_MS = 4_000;
/** Reading, deciding and reaching the button takes longer. */
const ACTION_MS = 8_000;
const READING_MS = 30_000;
/** One failure is often reported twice: by the page, and for all pages. */
const SAME_FAILURE_MS = 400;
/** So soon after a failure a page shows it for the same reason. */
const JUST_NOW_MS = 1_000;

type Kind = "done" | "failed" | "working";

export interface Message {
  /** Changes with every message, so that its time starts again. */
  turn: number;
  kind: Kind;
  words: string;
  /** Rare: a second, quieter line. */
  detail?: string;
  action?: { label: "Undo" | "Try again"; run: () => unknown };
  /** Null: it stays until it is answered, or until the next one. */
  ms: number | null;
}

interface Options {
  detail?: string;
  undo?: () => unknown;
}

let message: Message | null = null;
let turn = 0;
let lastFailure: { at: number; error: unknown } | null = null;
let lastReport: { at: number; turn: number } | null = null;
const watchers = new Set<() => void>();
const listeners = new Set<(kind: Kind) => void>();

/** One place, one message: a new one takes the place of the old one. */
function show(next: Omit<Message, "turn">) {
  message = { ...next, turn: ++turn };
  for (const watcher of watchers) watcher();
  for (const listener of listeners) listener(next.kind);
  return turn;
}

export const currentToast = () => message;

/** Closes the message, unless another one stands there by now. */
export function closeToast(of = turn) {
  if (message?.turn !== of) return;
  message = null;
  for (const watcher of watchers) watcher();
}

/** Closes what `report` has just said, because the page says it as well. */
export function takeBackReport() {
  if (lastReport && Date.now() - lastReport.at < JUST_NOW_MS)
    closeToast(lastReport.turn);
}

export function watchToast(watcher: () => void) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

/** For the phone, which can be felt as well. Returns how to stop. */
export function onToast(listener: (kind: Kind) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const undoOf = (undo: Options["undo"]) =>
  undo && { label: "Undo" as const, run: undo };

const done = (words: string, { detail, undo }: Options = {}) =>
  void show({
    kind: "done",
    words,
    detail,
    action: undoOf(undo),
    ms: undo ? ACTION_MS : SHORT_MS,
  });

function fail(
  doing: string | undefined,
  error: unknown,
  retry?: () => unknown,
) {
  const isSame =
    lastFailure !== null && Date.now() - lastFailure.at < SAME_FAILURE_MS;
  // A page that only knows what failed still gets the reason.
  const cause = error ?? (isSame ? lastFailure?.error : undefined);
  lastFailure = { at: Date.now(), error: cause };
  show({
    kind: "failed",
    // The button says it already.
    words: retry
      ? failureWords(cause, doing).replace(/ Try again\.$/, "")
      : failureWords(cause, doing),
    action: retry && { label: "Try again", run: retry },
    ms: retry ? null : ACTION_MS,
  });
}

const cased = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const what = (thing: string | undefined, happened: string) =>
  thing ? `${cased(thing)} ${happened}` : cased(happened);

/**
 * The one way to tell somebody what happened. Plain words, no exclamation
 * marks, no "successfully".
 *
 * Use none when the page shows it anyway, when a field is wrong (say it below
 * the field), or while something loads.
 */
export const toast = {
  /** "Saved", or "Mark saved". */
  saved: (thing?: string, options?: Options) =>
    done(what(thing, "saved"), options),
  /** "Copied", or "Link copied". */
  copied: (thing?: string) => done(what(thing, "copied")),
  /** "Deleted", or "Folder deleted". */
  deleted: (thing?: string, options?: Options) =>
    done(what(thing, "deleted"), options),
  /** Anything else that worked: "Class 53 added". */
  done,
  /**
   * `doing` completes "Could not ...": "save the name". With the error, words
   * the server wrote for people take its place. With `retry` it stays until it
   * is answered.
   */
  failed: (doing: string, error?: unknown, retry?: () => unknown) =>
    fail(doing, error, retry),
  /** For all pages at once, when a request fails and no page speaks up. */
  report: (error: unknown) => {
    fail(undefined, error);
    lastReport = { at: Date.now(), turn };
  },
  /** Something to know first, when there is no field to say it below. */
  check: (words: string, { detail }: Pick<Options, "detail"> = {}) =>
    void show({ kind: "failed", words, detail, ms: ACTION_MS }),
  /** Only for work that goes on while the person moves to other pages. */
  working: (first: string) => {
    let own = 0;
    const say = (words: string) => {
      own = show({ kind: "working", words, ms: null });
    };
    say(first);
    return {
      say,
      done,
      /** It ended in another way, and there is something to read about it. */
      check: (words: string, detail: string) =>
        void show({ kind: "failed", words, detail, ms: READING_MS }),
      failed: (doing: string, error?: unknown) => fail(doing, error),
      close: () => closeToast(own),
    };
  },
};
