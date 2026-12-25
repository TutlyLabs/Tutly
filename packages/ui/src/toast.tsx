"use client";

import * as React from "react";
import { Check, CircleAlert, LoaderCircle, X } from "lucide-react";
import { toast as sonner, Toaster as Sonner } from "sonner";

import { cn } from "@tutly/utils";

import { failureWords } from "./failure-words";

const SHORT_MS = 4_000;
/** Reading the line, deciding and reaching the button takes longer. */
const UNDO_MS = 8_000;
const LONG_MS = 30_000;
/** One failure is often reported twice: by the page, and for all pages. */
const SAME_FAILURE_MS = 400;

type Kind = "done" | "failed" | "working";

const listeners = new Set<(kind: Kind) => void>();

/** For the phone, which can be felt as well. Returns how to stop. */
export function onToast(listener: (kind: Kind) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

interface Options {
  /** A second, quieter line. */
  detail?: string;
  undo?: () => unknown;
}

const ICONS = { done: Check, failed: CircleAlert, working: LoaderCircle };

function Message({
  id,
  kind,
  words,
  detail,
  undo,
  stays,
}: Options & {
  id: string | number;
  kind: Kind;
  words: string;
  /** Long enough to be in the way, so it can be closed. */
  stays?: boolean;
}) {
  const Icon = ICONS[kind];
  const button =
    "relative cursor-pointer rounded-full after:absolute after:-inset-1.5";
  return (
    <div
      data-slot="toast"
      className="bg-raised text-foreground shadow-float rounded-box flex w-full items-center gap-3 py-3 pr-3 pl-3.5 md:w-90"
    >
      <Icon
        aria-hidden
        className={cn(
          "size-5 shrink-0",
          kind === "working" && "motion-safe:animate-spin",
        )}
      />
      <p className="min-w-0 flex-1 text-[0.90625rem] leading-snug font-semibold">
        {words}
        {detail && (
          <span className="text-muted-foreground block text-sm font-normal">
            {detail}
          </span>
        )}
      </p>
      {undo && (
        <button
          type="button"
          className={cn(
            button,
            "bg-track shrink-0 px-3.5 py-1.5 text-sm font-semibold",
          )}
          onClick={() => {
            sonner.dismiss(id);
            void undo();
          }}
        >
          Undo
        </button>
      )}
      {stays && (
        <button
          type="button"
          aria-label="Close"
          className={cn(
            button,
            "text-muted-foreground hover:text-foreground p-1.5",
          )}
          onClick={() => sonner.dismiss(id)}
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

let shown = 0;

function show(
  kind: Kind,
  words: string,
  { id, duration, ...rest }: Options & { id: string; duration: number },
) {
  const stays = duration > UNDO_MS && kind !== "working";
  sonner.custom(
    (key) => (
      <Message
        key={words}
        id={key}
        kind={kind}
        words={words}
        stays={stays}
        {...rest}
      />
    ),
    // A message that is shown again starts over only when its time differs.
    { id, duration: duration + (++shown % 2) },
  );
  for (const listener of listeners) listener(kind);
}

const cased = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

const done = (words: string, options: Options = {}) => {
  show("done", words, {
    ...options,
    // The same words again renew the message instead of adding one.
    id: `done:${words}`,
    duration: options.undo ? UNDO_MS : SHORT_MS,
  });
};

let lastFailure: { id: string; at: number; error: unknown } | null = null;

function fail(
  words: string,
  error?: unknown,
  id = `failed:${words}`,
  detail?: string,
) {
  const now = Date.now();
  const before =
    lastFailure && now - lastFailure.at < SAME_FAILURE_MS ? lastFailure : null;
  if (before && before.id !== id) sonner.dismiss(before.id);
  lastFailure = { id, at: now, error: error ?? before?.error };
  show("failed", words, { id, detail, duration: SHORT_MS });
}

/** What the server said a moment ago, for a page that only says what failed. */
const reportedError = () =>
  lastFailure && Date.now() - lastFailure.at < SAME_FAILURE_MS
    ? lastFailure.error
    : undefined;

const tooMany = (error: unknown) =>
  (error as { data?: { httpStatus?: number } } | null)?.data?.httpStatus ===
  429;

let works = 0;

/**
 * The one way to tell somebody what happened. Plain words, no exclamation
 * marks, no "successfully".
 */
export const toast = {
  /** "Saved", or "Profile saved". */
  saved: (what?: string, options?: Options) =>
    done(what ? `${cased(what)} saved` : "Saved", options),
  /** "Copied", or "Link copied". */
  copied: (what?: string) => done(what ? `${cased(what)} copied` : "Copied"),
  /** "Deleted", or "Folder deleted". */
  deleted: (what?: string, options?: Options) =>
    done(what ? `${cased(what)} deleted` : "Deleted", options),
  /** Anything else that worked: "Holiday added". */
  done,
  /**
   * `doing` completes "Could not ...": "save the name". With the error, words
   * the server meant for people take its place.
   */
  failed: (doing: string, error?: unknown) => {
    const cause = error ?? reportedError();
    fail(failureWords(cause, doing), cause);
  },
  /** For all pages at once, when a request fails and no page speaks up. */
  report: (error: unknown) =>
    fail(failureWords(error), error, tooMany(error) ? "failed:429" : undefined),
  /** Something to do or know first: "Choose a class first". */
  check: (words: string, { detail }: Pick<Options, "detail"> = {}) =>
    fail(words, undefined, undefined, detail),
  /** For what takes longer. Ends with `done`, `failed` or `close`. */
  working: (words: string) => {
    const id = `working:${++works}`;
    const say = (next: string) =>
      show("working", next, { id, duration: Infinity });
    say(words);
    return {
      say,
      done: (next: string, options: Options = {}) =>
        show("done", next, {
          ...options,
          id,
          duration: options.undo ? UNDO_MS : SHORT_MS,
        }),
      /** It ended in another way, and there is something to read about it. */
      check: (next: string, detail: string) =>
        show("failed", next, { id, detail, duration: LONG_MS }),
      failed: (doing: string, error?: unknown) => {
        const cause = error ?? reportedError();
        fail(failureWords(cause, doing), cause, id);
      },
      close: () => void sonner.dismiss(id),
    };
  },
};

/** Above the tabs on a phone, bottom right on a desktop. Belongs in the layout once. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      containerAriaLabel="Messages"
      visibleToasts={3}
      gap={8}
      offset={{ bottom: "var(--toast-bottom)", right: 24 }}
      mobileOffset={{ bottom: "var(--toast-bottom)", left: 16, right: 16 }}
      toastOptions={{ unstyled: true, className: "w-full" }}
    />
  );
}
