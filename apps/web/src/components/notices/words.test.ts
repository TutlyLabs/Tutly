import { describe, expect, it, vi } from "vitest";

import type { Notice } from "./words";
import { groupNotices, noticeTime, noticeWords, safeHref } from "./words";

vi.mock("next/link", () => ({ default: () => null }));

const course = { id: "c1", title: "Web Development" };
const person = { id: "p", name: "Arjun Menon", username: "arjun", image: null };
const make = (
  content: Notice["content"],
  rest: Partial<Notice> = {},
): Notice => ({
  ids: ["n"],
  at: new Date(),
  unread: true,
  count: 1,
  person,
  course,
  content,
  ...rest,
});
const say = noticeWords;
const cls = (
  title: string,
  number: number | null = null,
  hasRecording = true,
) => ({
  id: title,
  title,
  number,
  hasRecording,
});

describe("what a row says", () => {
  it("names a class without a name by its number", () => {
    expect(
      say(make({ kind: "class", classes: [cls("session-52", 52)] })),
    ).toEqual({
      title: "New: Class 52",
      about: null,
      href: "/courses/class?id=c1&classId=session-52",
      action: "Watch",
    });
  });

  it("adds the number to a class with a name", () => {
    const { about, action } = say(
      make({ kind: "class", classes: [cls("Closures", 7, false)] }),
    );
    expect(about).toBe("Class 7");
    expect(action).toBe("Open");
  });

  it("lists several things of one day in one row", () => {
    const classes = ["session-1", "session-2", "session-3", "session-4"].map(
      (title) => cls(title),
    );
    expect(say(make({ kind: "class", classes }, { count: 4 }))).toMatchObject({
      title: "4 new classes",
      about: "Classes 1, 2 and 2 more",
      href: "/courses/detail?id=c1",
      action: "Open",
    });
    expect(
      say(make({ kind: "class", classes: classes.slice(0, 3) }, { count: 3 }))
        .about,
    ).toBe("Classes 1, 2 and 3");
    expect(
      say(
        make(
          {
            kind: "class",
            classes: [cls("Closures"), cls("The event loop"), cls("session-3")],
          },
          { count: 3 },
        ),
      ).about,
    ).toBe("Closures, The event loop and 1 more");
  });

  it("says that a missed class can be watched", () => {
    expect(
      say(make({ kind: "missed", classes: [cls("session-9", 9)] })),
    ).toMatchObject({
      title: "You missed Class 9",
      about: "The recording is up",
      action: "Watch",
    });
    expect(
      say(make({ kind: "recording", classes: [cls("session-9", 9)] })).title,
    ).toBe("Arjun Menon sent you the recording of Class 9");
  });

  it("offers the next step of an assignment", () => {
    const work = (status: object) =>
      say(
        make({
          kind: "assignment",
          work: [{ id: "a", title: "Cart", dueDate: null, status }],
        } as Notice["content"]),
      );
    expect(work({ kind: "todo", started: false }).action).toBe("Start");
    expect(work({ kind: "todo", started: true }).action).toBe("Continue");
    const due = (days: number) =>
      say(
        make({
          kind: "assignment",
          work: [
            {
              id: "a",
              title: "Cart",
              dueDate: new Date(Date.now() + days * 24 * 60 * 60_000),
              status: { kind: "todo", started: false },
            },
          ],
        }),
      ).about;
    expect(due(1)).toMatch(/^Due tomorrow, /);
    expect(due(3)).toMatch(/^Due [A-Z][a-z]+day, /);
    expect(work({ kind: "waiting" })).toMatchObject({
      about: "Handed in",
      action: "Open",
    });
  });

  it("has a capital only at its beginning", () => {
    const missed = make({ kind: "missed", classes: [cls("Joins", 9)] });
    expect(say(missed).about).toBe("Class 9, the recording is up");
  });

  it("takes a numbered title apart", () => {
    const titled = (title: string) => {
      const status = { kind: "todo", started: false } as const;
      const work = [{ id: "a", title, dueDate: null, status }];
      return say(make({ kind: "assignment", work }));
    };
    expect(titled("Assignment 11: a form that validates")).toMatchObject({
      title: "New: Assignment 11",
      about: "a form that validates",
    });
    expect(titled("Note: read this")).toMatchObject({
      title: "New: Note: read this",
      about: null,
    });
  });

  it("shows the mark and the words of the mentor", () => {
    const marked = {
      id: "a",
      title: "Cart",
      score: 8,
      maxScore: 10,
      feedback: "Clean",
    };
    expect(say(make({ kind: "marked", work: [marked] }))).toMatchObject({
      title: "Arjun Menon marked Cart",
      about: "8 of 10, “Clean”",
    });
    expect(
      say(make({ kind: "marked", work: [marked] }, { person: null })).title,
    ).toBe("Cart was marked");
  });

  it("lets people reply only where they may write", () => {
    const chat = (canReply: boolean, count = 1) =>
      say(
        make(
          {
            kind: "mention",
            groupId: "g",
            group: "Team",
            isDirect: false,
            quote: "Hi",
            canReply,
          },
          { count },
        ),
      );
    expect(chat(true)).toMatchObject({
      title: "Arjun Menon mentioned you in Team",
      about: "Hi",
      action: "Reply",
    });
    expect(chat(false).action).toBe("Open");
    expect(chat(true, 3).title).toBe("You were mentioned 3 times in Team");
  });

  it("shows other messages as they are and follows only safe links", () => {
    expect(
      say(make({ kind: "text", text: "Fees: due today", url: "/x" })),
    ).toMatchObject({ title: "Fees", about: "due today", href: "/x" });
    for (const url of [
      "//evil.test",
      "/\\evil.test",
      "javascript:x",
      "http://a.b",
    ]) {
      expect(safeHref(url)).toBeNull();
    }
    expect(safeHref("https://a.b")).toBe("https://a.b");
  });
});

describe("when it was", () => {
  const now = new Date("2026-12-24T10:00:00+05:30"); // a Thursday
  const at = (time: string) => new Date(`2026-12-${time}:00+05:30`);

  it("sorts into three groups by the day in India", () => {
    const items = ["24T00:10", "23T23:50", "20T12:00", "10T12:00"].map((time) =>
      make({ kind: "text", text: time, url: null }, { at: at(time) }),
    );
    expect(groupNotices(items, now).map(([group]) => group)).toEqual([
      "Today",
      "Yesterday",
      "Earlier",
    ]);
  });

  it("tells the time first and the day later", () => {
    expect(noticeTime(at("23T21:14"), now)).toBe("9:14 pm");
    expect(noticeTime(at("20T12:00"), now)).toBe("Sunday");
    expect(noticeTime(at("10T12:00"), now)).toBe("10 December");
  });
});
