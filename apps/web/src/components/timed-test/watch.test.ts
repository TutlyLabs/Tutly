import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TestEvent } from "./session";
import { createPasteRule, watchLeaving } from "./watch";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function open() {
  const page = { hidden: false, focus: true };
  const target = new EventTarget();
  const events: TestEvent[] = [];
  const stop = watchLeaving(
    (event) => events.push(event),
    { isHidden: () => page.hidden, hasFocus: () => page.focus },
    target as unknown as Window,
    () => Date.now(),
  );
  const change = (changes: Partial<typeof page>, event: string) => {
    Object.assign(page, changes);
    target.dispatchEvent(new Event(event));
  };
  return { events, change, stop };
}

describe("leaving the window", () => {
  it("is noted with its length", () => {
    const { events, change } = open();
    change({ focus: false }, "blur");
    vi.advanceTimersByTime(2_000);
    expect(events).toEqual([{ kind: "left" }]);
    // The window is covered as well, that is still one time.
    change({ hidden: true }, "visibilitychange");
    vi.advanceTimersByTime(38_000);
    change({ focus: true, hidden: false }, "focus");
    vi.advanceTimersByTime(10);
    expect(events).toEqual([
      { kind: "left" },
      { kind: "returned", seconds: 40 },
    ]);
  });

  it("is not a short change of the focus", () => {
    const { events, change } = open();
    change({ focus: false }, "blur");
    vi.advanceTimersByTime(1_000);
    change({ focus: true }, "focus");
    vi.advanceTimersByTime(10_000);
    expect(events).toEqual([]);
  });

  it("is not a click into a frame of the page", () => {
    const { events, change } = open();
    // The window loses the focus, the document keeps it.
    change({}, "blur");
    vi.advanceTimersByTime(60_000);
    expect(events).toEqual([]);
  });

  it("ends with the test", () => {
    const { events, change, stop } = open();
    stop();
    change({ focus: false }, "blur");
    vi.advanceTimersByTime(60_000);
    expect(events).toEqual([]);
  });
});

describe("pasting", () => {
  it("is free for what was copied in the test itself", () => {
    const rule = createPasteRule(true);
    rule.copied("my  own\nwords here");
    expect(rule.pasted("own words")).toEqual({ isStopped: false, event: null });
  });

  it("is noted, and stopped only where the teacher wants it", () => {
    const text = "from another page";
    expect(createPasteRule(false).pasted(text)).toEqual({
      isStopped: false,
      event: { kind: "paste", length: 17 },
    });
    expect(createPasteRule(true).pasted(text)).toEqual({
      isStopped: true,
      event: { kind: "paste", length: 17, isBlocked: true },
    });
  });
});
