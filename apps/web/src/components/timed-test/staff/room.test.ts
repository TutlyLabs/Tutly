import { describe, expect, it } from "vitest";

import {
  findRows,
  mergeRoom,
  minutesLeft,
  noticedWords,
  standWords,
  type Room,
  type RoomRow,
} from "./room";

const row = (username: string, more: Partial<RoomRow> = {}): RoomRow => ({
  id: username,
  username,
  rollNumber: username.toUpperCase(),
  name: `Student ${username}`,
  image: null,
  stand: "writing",
  startedAt: null,
  endsAt: null,
  handedInAt: null,
  ownEnd: null,
  answered: 0,
  questions: 30,
  left: 0,
  leftSeconds: 0,
  pasted: 0,
  blocked: 0,
  offlineSeconds: 0,
  awaySince: null,
  silentSince: null,
  waitsSince: null,
  extraMinutes: 0,
  ...more,
});
const room = (rows: RoomRow[], isComplete = true, mark = "a:1") =>
  ({ mark, isComplete, rows }) as Room;

describe("what comes in every few seconds", () => {
  it("changes only the rows that have changed", () => {
    const before = room([row("a"), row("b"), row("c")]);
    const after = mergeRoom(
      before,
      room([row("b", { answered: 5 })], false, "a:2"),
    )!;
    expect(after.mark).toBe("a:2");
    expect(after.rows.map(({ answered }) => answered)).toEqual([0, 5, 0]);
    expect(after.rows[0]).toBe(before.rows[0]);
  });

  it("keeps the list itself when nothing has changed", () => {
    const before = room([row("a")]);
    expect(mergeRoom(before, room([], false))!.rows).toBe(before.rows);
  });

  it("asks for everything when it does not know somebody", () => {
    expect(mergeRoom(null, room([], false))).toBeNull();
    expect(mergeRoom(room([row("a")]), room([row("new")], false))).toBeNull();
  });
});

describe("the words of a row", () => {
  it("says what, how often and how long, and nothing when nothing was", () => {
    expect(noticedWords(row("a"))).toBe("");
    expect(noticedWords(row("a", { left: 1, leftSeconds: 40 }))).toBe(
      "Left the window once, 40 seconds",
    );
    expect(
      noticedWords(
        row("a", { left: 4, leftSeconds: 121, blocked: 2, offlineSeconds: 60 }),
      ),
    ).toBe(
      "Left the window 4 times, 2 minutes. Tried to paste 2 times. No internet for 1 minute",
    );
  });

  it("counts the time by the clock of the server", () => {
    const writing = row("a", { endsAt: new Date(10 * 60_000) });
    expect(minutesLeft(writing, 0)).toBe(10);
    expect(minutesLeft(writing, 9.5 * 60_000)).toBe(1);
    expect(minutesLeft(writing, 11 * 60_000)).toBe(0);
    expect(standWords(writing, 10, false)).toBe("10 min");
    const away = row("b", { stand: "notStarted" });
    expect(standWords(away, null, false)).toBe("Not started");
    expect(standWords(away, null, true)).toBe("Was not there");
  });
});

it("finds by stand, by name and by roll number", () => {
  const rows = [
    row("24d1", { name: "Ananya Rao" }),
    row("24d2", { name: "Kabir Khan", stand: "handedIn" }),
  ];
  expect(findRows(rows, "handedIn", "")).toEqual([rows[1]]);
  expect(findRows(rows, "all", "rao ana")).toEqual([rows[0]]);
  expect(findRows(rows, "all", "24D2")).toEqual([rows[1]]);
  expect(findRows(rows, "writing", "24d2")).toEqual([]);
});
