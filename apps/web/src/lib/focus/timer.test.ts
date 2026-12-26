import { describe, expect, it } from "vitest";

import type { Changes, FocusSession } from "../planner/types";
import type { Timer } from "./timer";
import { NOW, session } from "../planner/test-kit";
import {
  addTime,
  answer,
  doneOn,
  end,
  endRest,
  goOn,
  minutesFor,
  pause,
  settle,
  start,
  sumSince,
  timerOf,
} from "./timer";

/** Minutes after 16:00. */
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const TASK = { forId: "todo", title: "DBMS record", trackerId: null };
const USUAL = { minutes: 25, rest: 5 };

/** Goes through several steps like a device does. */
function run(...steps: [number, (timer: Timer, now: Date) => Changes][]) {
  let rows: FocusSession[] = [];
  const apply = ({ sessions = [] }: Changes) => {
    const after = new Map(rows.map((row) => [row.id, row]));
    for (const { id, set } of sessions)
      after.set(id, {
        ...(after.get(id) ?? session({ id, startedAt: null, endsAt: null })),
        ...set,
      });
    rows = [...after.values()].filter(({ deletedAt }) => !deletedAt);
  };
  apply(start(null, TASK, USUAL, NOW));
  for (const [minutes, step] of steps)
    apply(step(timerOf(rows, at(minutes))!, at(minutes)));
  return rows;
}
const shown = (rows: FocusSession[], minutes: number) => {
  const timer = timerOf(rows, at(minutes));
  return timer && { phase: timer.phase, left: timer.leftSec / 60 };
};

describe("the timer", () => {
  it("runs, rests, and then waits", () => {
    const rows = run();
    expect(shown(rows, 0)).toEqual({ phase: "RUNS", left: 25 });
    expect(shown(rows, 24)).toEqual({ phase: "RUNS", left: 1 });
    expect(shown(rows, 25)).toEqual({ phase: "REST", left: 5 });
    expect(shown(rows, 30)).toEqual({ phase: "READY", left: 25 });
    expect(timerOf(rows, at(10))).toMatchObject({ share: 0.4, until: at(25) });
    const rest = timerOf(rows, at(26));
    expect(rest?.share).toBeCloseTo(0.2);
    expect(rest?.until).toEqual(at(30));
  });

  it("keeps the question for the day, and the offer for half an hour", () => {
    expect(shown(run(), 300)?.phase).toBe("READY");
    expect(shown(run(), 60 * 9)).toBeNull();
    const answered = run([26, answer]);
    expect(shown(answered, 27)?.phase).toBe("REST");
    expect(shown(answered, 59)?.phase).toBe("READY");
    expect(shown(answered, 61)).toBeNull();
  });

  it("moves its end when it is paused", () => {
    const rows = run([10, pause]);
    expect(shown(rows, 40)).toEqual({ phase: "PAUSED", left: 15 });
    const again = run([10, pause], [40, goOn]);
    expect(timerOf(again, at(40))).toMatchObject({
      phase: "RUNS",
      until: at(55),
    });
    expect(minutesFor(again, "todo", at(55))).toBe(25);
  });

  it("gets longer, also while it is paused", () => {
    expect(shown(run([20, addTime]), 20)).toEqual({ phase: "RUNS", left: 10 });
    const rows = run([20, pause], [22, addTime], [30, goOn]);
    expect(timerOf(rows, at(30))?.until).toEqual(at(40));
    expect(minutesFor(rows, "todo", at(60))).toBe(30);
  });

  it("keeps the minutes when it ends early", () => {
    const rows = run([7, end]);
    expect(shown(rows, 7)).toBeNull();
    expect(doneOn(rows, "2026-12-26", at(7))).toMatchObject([{ minutes: 7 }]);
    const paused = run([10, pause], [50, end]);
    expect(minutesFor(paused, "todo", at(50))).toBe(10);
  });

  it("forgets a slip of the finger", () => {
    expect(run([0.5, end])).toEqual([]);
  });

  it("is one: a new one ends the old one", () => {
    const next = { ...TASK, forId: "other" };
    const rows = run([10, (timer, now) => start(timer, next, USUAL, now)]);
    expect(rows).toHaveLength(2);
    expect(timerOf(rows, at(11))?.session.forId).toBe("other");
    expect(minutesFor(rows, "todo", at(11))).toBe(10);
  });

  it("lets the break end earlier", () => {
    expect(shown(run([27, endRest]), 27)?.phase).toBe("READY");
  });
});

describe("what is settled later", () => {
  const counted = { trackerId: "guitar" };

  it("adds the minutes to the tracker once", () => {
    const rows = [session({ id: "a", ...counted })];
    expect(settle(rows, at(24))).toEqual({ sessions: [], entries: [] });
    const { sessions, entries } = settle(rows, at(25));
    expect(entries).toEqual([
      {
        id: "guitar:focus:a",
        set: {
          trackerId: "guitar",
          itemId: null,
          day: "2026-12-26",
          amount: 25,
        },
      },
    ]);
    expect(sessions).toEqual([{ id: "a", set: { countedAt: at(25) } }]);
    const after = [{ ...rows[0]!, countedAt: at(25) }];
    expect(settle(after, at(26)).entries).toEqual([]);
  });

  it("ends a pause that nobody comes back to", () => {
    const rows = [session({ pausedAt: at(10) })];
    expect(settle(rows, at(60)).sessions).toEqual([]);
    expect(settle(rows, at(200)).sessions).toMatchObject([
      { set: { lengthSec: 600, endsAt: at(10), closedAt: at(200) } },
    ]);
  });
});

describe("what was done", () => {
  it("lists the day and adds up the week", () => {
    const before = (days: number) => ({
      startedAt: at(-days * 24 * 60),
      endsAt: at(-days * 24 * 60 + 25),
    });
    const rows = [
      session({ title: "Today" }),
      session({ title: "Yesterday", ...before(1) }),
      session({ title: "Last week", ...before(8) }),
    ];
    const titles = doneOn(rows, "2026-12-26", at(25)).map((one) => one.title);
    expect(titles).toEqual(["Today"]);
    expect(doneOn(rows, "2026-12-26", at(5))).toEqual([]);
    const sums = (minutes: number) => sumSince(rows, "2026-12-21", at(minutes));
    expect(sums(10)).toEqual({ minutes: 25, days: 1 });
    expect(sums(25)).toEqual({ minutes: 50, days: 2 });
  });
});
