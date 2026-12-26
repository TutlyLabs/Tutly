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
const say = (notice: Notice, showCourse = false) => {
  const { text, ...rest } = noticeWords(notice, showCourse);
  return { text: text.map(({ words }) => words).join(" "), ...rest };
};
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
      text: "New class: Class 52",
      facts: [],
      quote: null,
      href: "/courses/class?id=c1&classId=session-52",
      action: "Watch",
    });
  });

  it("adds the number to a class with a name, and the course when asked", () => {
    const { facts, action } = say(
      make({ kind: "class", classes: [cls("Closures", 7, false)] }),
      true,
    );
    expect(facts).toEqual(["Class 7", "Web Development"]);
    expect(action).toBe("Open");
  });

  it("lists several things of one day in one row", () => {
    const classes = ["session-1", "session-2", "session-3", "session-4"].map(
      (title) => cls(title),
    );
    expect(say(make({ kind: "class", classes }, { count: 4 }))).toMatchObject({
      text: "4 new classes",
      facts: ["Classes 1, 2 and 2 more"],
      href: "/courses/detail?id=c1",
      action: "Open",
    });
    expect(
      say(make({ kind: "class", classes: classes.slice(0, 3) }, { count: 3 }))
        .facts,
    ).toEqual(["Classes 1, 2 and 3"]);
    expect(
      say(
        make(
          {
            kind: "class",
            classes: [cls("Closures"), cls("The event loop"), cls("session-3")],
          },
          { count: 3 },
        ),
      ).facts,
    ).toEqual(["Closures, The event loop and 1 more"]);
  });

  it("says that a missed class can be watched", () => {
    expect(
      say(make({ kind: "missed", classes: [cls("session-9", 9)] })),
    ).toMatchObject({
      text: "You missed Class 9",
      facts: ["The recording is up"],
      action: "Watch",
    });
    expect(
      say(make({ kind: "recording", classes: [cls("session-9", 9)] })).text,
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
      ).facts[0];
    expect(due(1)).toMatch(/^Due tomorrow, /);
    expect(due(3)).toMatch(/^Due [A-Z][a-z]+day, /);
    expect(work({ kind: "waiting" })).toMatchObject({
      facts: ["Handed in"],
      action: "Open",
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
      text: "Arjun Menon marked Cart",
      facts: ["8 of 10"],
      quote: "Clean",
    });
    expect(
      say(make({ kind: "marked", work: [marked] }, { person: null })).text,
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
      text: "Arjun Menon mentioned you in Team",
      action: "Reply",
    });
    expect(chat(false).action).toBe("Open");
    expect(chat(true, 3).text).toBe("You were mentioned 3 times in Team");
  });

  it("shows other messages as they are and follows only safe links", () => {
    expect(
      say(make({ kind: "text", text: "Fees: due today", url: "/x" })),
    ).toMatchObject({ text: "Fees", facts: ["due today"], href: "/x" });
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

  it("sorts into four groups by the day in India", () => {
    const items = ["24T00:10", "23T23:50", "20T12:00", "10T12:00"].map((time) =>
      make({ kind: "text", text: time, url: null }, { at: at(time) }),
    );
    expect(groupNotices(items, now).map(([group]) => group)).toEqual([
      "Today",
      "Yesterday",
      "This week",
      "Earlier",
    ]);
  });

  it("tells the time first and the day later", () => {
    expect(noticeTime(at("23T21:14"), now)).toBe("9:14 pm");
    expect(noticeTime(at("20T12:00"), now)).toBe("Sunday");
    expect(noticeTime(at("10T12:00"), now)).toBe("10 December");
  });
});
