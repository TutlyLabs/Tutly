import type { TestEvent } from "./session";

/**
 * Shorter than this is a notification that took the focus, or a dialog of a
 * password manager. Nobody reads an answer in it.
 */
export const TOO_SHORT_MS = 1_500;

interface Page {
  isHidden: () => boolean;
  hasFocus: () => boolean;
}

const thisPage: Page = {
  isHidden: () => document.visibilityState === "hidden",
  hasFocus: () => document.hasFocus(),
};

/**
 * Notices that the window was left, and for how long. Focus that moves into a
 * frame of the page, such as an exercise, is not leaving.
 */
export function watchLeaving(
  report: (event: TestEvent) => void,
  page: Page = thisPage,
  target: Pick<Window, "addEventListener" | "removeEventListener"> = window,
  clock = () => performance.now(),
) {
  let since: number | null = null;
  let isReported = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const isAway = () => page.isHidden() || !page.hasFocus();
  const say = () => {
    if (since === null || isReported || !isAway()) return;
    isReported = true;
    report({ kind: "left" });
  };
  const look = () => {
    if (isAway()) {
      if (since !== null) return;
      since = clock();
      timer = setTimeout(say, TOO_SHORT_MS);
      return;
    }
    if (since === null) return;
    clearTimeout(timer);
    const ms = clock() - since;
    // Timers sleep in a hidden window, so it may not be reported yet.
    if (!isReported && ms >= TOO_SHORT_MS) report({ kind: "left" });
    if (isReported || ms >= TOO_SHORT_MS)
      report({ kind: "returned", seconds: Math.round(ms / 1000) });
    since = null;
    isReported = false;
  };
  // The browser tells about the new focus a moment after the event.
  const lookSoon = () => void setTimeout(look, 0);

  const events = ["blur", "focus", "visibilitychange"] as const;
  const options = { capture: true };
  for (const name of events) target.addEventListener(name, lookSoon, options);
  return () => {
    clearTimeout(timer);
    for (const name of events)
      target.removeEventListener(name, lookSoon, options);
  };
}

/**
 * Text that was copied inside the test may be moved around. Everything else is
 * noted, and stopped where the teacher wants that.
 */
export function createPasteRule(isBlocked: boolean) {
  let own = "";
  const plain = (text: string) => text.replace(/\s+/g, " ").trim();
  return {
    copied: (text: string) => {
      own = plain(text);
    },
    /** What to do with a text that is pasted or dropped. */
    pasted(text: string): { isStopped: boolean; event: TestEvent | null } {
      const given = plain(text);
      if (!given || own.includes(given))
        return { isStopped: false, event: null };
      return {
        isStopped: isBlocked,
        event: {
          kind: "paste",
          length: text.length,
          ...(isBlocked && { isBlocked }),
        },
      };
    },
  };
}
