import { describe, expect, it } from "vitest";

import type { Chat, Message } from "./chats";
import {
  arrange,
  chatName,
  chatTime,
  countReactions,
  eventWords,
  lastWords,
  toggleMine,
} from "./chats";
import { plainText, readMessage } from "./text";

const at = (iso: string) => new Date(`${iso}+05:30`);
const kabir = { id: "u2", name: "KABIR KHAN", username: "kabir", image: null };

const chat = (rest: Partial<Chat> = {}): Chat => ({
  id: "g1",
  kind: "COURSE",
  name: "Web",
  course: null,
  person: null,
  faces: [],
  people: 9,
  unread: 0,
  isAdmin: false,
  canPost: true,
  lastReadAt: null,
  last: null,
  ...rest,
});
const last = (rest: Partial<NonNullable<Chat["last"]>>): Partial<Chat> => ({
  last: {
    at: at("2026-12-17T10:00"),
    type: "TEXT",
    text: "Hello",
    by: { id: "u2", name: "KABIR KHAN" },
    ...rest,
  },
});

describe("reading a message", () => {
  it("finds links, names and code", () => {
    expect(
      readMessage("@kabir see https://a.test/b?c=1. Use `map`, mail a@b.test"),
    ).toEqual([
      {
        kind: "text",
        parts: [
          { kind: "mention", text: "kabir" },
          { kind: "text", text: " see " },
          { kind: "link", text: "https://a.test/b?c=1" },
          { kind: "text", text: ". Use " },
          { kind: "code", text: "map" },
          { kind: "text", text: ", mail a@b.test" },
        ],
      },
    ]);
  });

  it("keeps blocks of code apart, with their spaces", () => {
    const content = "One line:\n```js\nif (a) {\n  b @c\n}\n```\nDone";
    expect(readMessage(content)).toEqual([
      { kind: "text", parts: [{ kind: "text", text: "One line:" }] },
      { kind: "code", text: "if (a) {\n  b @c\n}" },
      { kind: "text", parts: [{ kind: "text", text: "Done" }] },
    ]);
    expect(plainText(content)).toBe("One line: if (a) { b @c } Done");
  });

  it("leaves an open fence as it is", () => {
    expect(readMessage("```js")).toEqual([
      { kind: "text", parts: [{ kind: "text", text: "```js" }] },
    ]);
  });
});

describe("the words of a chat", () => {
  it("name it after its people", () => {
    const person = { ...kabir, role: "MENTOR" };
    expect(chatName(chat({ kind: "DIRECT", person }))).toBe("KABIR KHAN");
    expect(
      chatName(chat({ kind: "MENTOR", person, name: "Web · KABIR's mentees" })),
    ).toBe("Kabir’s group");
    expect(chatName(chat())).toBe("Web");
  });

  it("say who wrote last", () => {
    expect(lastWords(chat(), "u1")).toBe("No messages yet");
    expect(lastWords(chat(last({})), "u1")).toBe("Kabir: Hello");
    expect(lastWords(chat(last({})), "u2")).toBe("You: Hello");
    const direct = { kind: "DIRECT" } as const;
    expect(lastWords(chat({ ...last({}), ...direct }), "u1")).toBe("Hello");
    expect(lastWords(chat(last({ type: "IMAGE" })), "u1")).toBe("Kabir: Photo");
    expect(
      lastWords(
        chat(
          last({ type: "ACTIVITY", text: "📚 New class added: session-52" }),
        ),
        "u1",
      ),
    ).toBe("New class: Class 52");
    expect(eventWords("Mentor cohort created with ARJUN MENON.")).toBe(
      "Arjun’s group began",
    );
    expect(eventWords("➕ Sana was added to the group")).toBe(
      "Sana was added to the group",
    );
  });

  it("say when", () => {
    const now = at("2026-12-17T20:00");
    expect(chatTime(at("2026-12-17T16:12"), now)).toBe("4:12 pm");
    expect(chatTime(at("2026-12-16T16:12"), now)).toBe("Yesterday");
    expect(chatTime(at("2026-12-08T16:12"), now)).toBe("8 December");
  });
});

const message = (id: string, time: string, rest: Partial<Message> = {}) =>
  ({
    id,
    type: "TEXT",
    content: id,
    createdAt: at(time),
    sender: { ...kabir, role: "STUDENT" },
    reactions: [],
    ...rest,
  }) as unknown as Message;

describe("arranging", () => {
  it("puts messages of one person together, but not over a break", () => {
    const me = { sender: { ...kabir, id: "u1" } } as Partial<Message>;
    const entries = arrange(
      [
        message("a", "2026-12-16T23:58"),
        message("b", "2026-12-17T00:01"),
        message("c", "2026-12-17T00:03"),
        message("d", "2026-12-17T00:04", me),
        message("e", "2026-12-17T00:05"),
        message("f", "2026-12-17T00:20"),
        message("g", "2026-12-17T00:21", { type: "ACTIVITY" }),
        message("h", "2026-12-17T00:22"),
      ],
      "u1",
      "e",
    );
    const short = entries.map((entry) =>
      entry.kind === "said"
        ? `${entry.isMine ? "me" : "said"} ${entry.messages.map(({ id }) => id).join("")}`
        : entry.kind,
    );
    expect(short).toEqual([
      ...["day", "said a", "day", "said bc", "me d", "new", "said e"],
      ...["said f", "event", "said h"],
    ]);
  });

  it("shows an own reaction before the server has answered", () => {
    const thumb = {
      emoji: "👍",
      count: 2,
      isMine: false,
      names: "Kabir, Sana",
    };
    const [mine] = toggleMine([thumb], "👍");
    expect(mine).toMatchObject({ count: 3, isMine: true });
    expect(toggleMine([mine!], "👍")).toEqual([thumb]);
    const [first] = toggleMine([], "🙏");
    expect(first).toMatchObject({ emoji: "🙏", count: 1, isMine: true });
    expect(toggleMine([first!], "🙏")).toEqual([]);
  });

  it("counts reactions by sign", () => {
    const by = (id: string, emoji: string) => ({
      ...{ id: `${id}${emoji}`, emoji, userId: id },
      user: { id, name: id },
    });
    const reactions = [by("u1", "👍"), by("u2", "👍"), by("u2", "🙏")];
    expect(
      countReactions(reactions as unknown as Message["reactions"], "u1"),
    ).toEqual([
      { emoji: "👍", count: 2, isMine: true, names: "u1, u2" },
      { emoji: "🙏", count: 1, isMine: false, names: "u2" },
    ]);
  });
});
