"use client";

import * as React from "react";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";

import { cn } from "@tutly/utils";

import type { Message } from "./toast-store";
import { closeToast, currentToast, watchToast } from "./toast-store";

export { currentToast, onToast, toast } from "./toast-store";

const ICONS = { done: Check, failed: TriangleAlert, working: LoaderCircle };

/** Runs down while nobody reads or uses the message. */
function useTimeOut({ turn, ms }: Message, held: boolean) {
  const left = React.useRef(ms);
  React.useEffect(() => {
    if (left.current === null || held) return;
    const since = Date.now();
    const timer = setTimeout(() => closeToast(turn), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, (left.current ?? 0) - (Date.now() - since));
    };
  }, [turn, held]);
}

function Note({ message }: { message: Message }) {
  const { kind, words, detail, action, turn } = message;
  const [isRead, setRead] = React.useState(false);
  const [isUsed, setUsed] = React.useState(false);
  useTimeOut(message, isRead || isUsed);
  const Icon = ICONS[kind];

  return (
    <div
      data-slot="toast"
      className="bg-raised text-foreground shadow-float rounded-box animate-in fade-in-0 slide-in-from-bottom-2 pointer-events-auto flex min-h-12 w-full items-center gap-2.5 py-1.5 pr-4.5 pl-4 text-[0.90625rem] leading-[1.35] font-[550] duration-200 motion-reduce:animate-none md:w-max md:max-w-110"
      onPointerEnter={() => setRead(true)}
      onPointerLeave={() => setRead(false)}
      onFocus={() => setUsed(true)}
      onBlur={() => setUsed(false)}
      // An open dialog takes a press outside of it as a wish to close.
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Icon
        aria-hidden
        className={cn(
          "text-muted-foreground size-4.5 shrink-0",
          kind === "failed" && !detail && "text-danger",
          kind === "working" && "motion-safe:animate-spin",
        )}
      />
      <p className="min-w-0 flex-1">
        {words}
        {detail && (
          <span className="text-muted-foreground block pb-1 text-sm font-normal">
            {detail}
          </span>
        )}
      </p>
      {action && (
        <button
          type="button"
          className="bg-soft dark:bg-white/8 relative -mr-2.5 ml-2 shrink-0 cursor-pointer rounded-[0.625rem] px-3.25 py-1.75 font-semibold whitespace-nowrap after:absolute after:-inset-1.5"
          onClick={() => {
            closeToast(turn);
            void action.run();
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Belongs in the layout, once. Bottom middle, on a phone above the tabs. */
export function Toaster() {
  const message = React.useSyncExternalStore(
    watchToast,
    currentToast,
    () => null,
  );
  const note = message && <Note key={message.turn} message={message} />;
  const isFailure = message?.kind === "failed";
  // Both exist all the time: a screen reader only hears what changes inside.
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-(--toast-bottom) z-[200] flex justify-center">
      <div role="status" aria-live="polite" className="contents">
        {!isFailure && note}
      </div>
      <div role="alert" aria-live="assertive" className="contents">
        {isFailure && note}
      </div>
    </div>
  );
}
