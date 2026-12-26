import { describe, expect, it } from "vitest";

import type { LogEntry } from "@tutly/utils/papers";

import { answerLines } from "./answer-text";
import { noticedFacts } from "./record";
import { keyOf, spotsOf } from "./spots";
import { fromTo, timeRule } from "./words";

const at = (time: string, day = 28) =>
  new Date(`2026-12-${day}T${time}:00+05:30`);

describe("the rule about time", () => {
  const front = {
    opensAt: at("10:00"),
    closesAt: at("11:15"),
    fullTimeUntil: at("10:15"),
    latestEnd: at("11:15"),
    minutes: 60,
    now: at("09:50"),
  };

  it("says how long, until when, and from when there is less", () => {
    expect(timeRule(front)).toEqual({
      title: "60 minutes, from the moment you start",
      text: "It closes at 11:15 am. Whoever starts after 10:15 am has less time.",
    });
  });

  it("names the day when it is not today", () => {
    expect(timeRule({ ...front, now: at("09:50", 25) }).text).toBe(
      "It closes on Monday at 11:15 am. Whoever starts after Monday, 10:15 am has less time.",
    );
  });

  it("is about the own end for whoever has more time", () => {
    const extra = { ...front, minutes: 75, latestEnd: at("11:30") };
    expect(timeRule(extra)).toEqual({
      title: "75 minutes, from the moment you start",
      text: "Start before 10:15 am to have all of it. For you it ends at 11:30 am at the latest.",
    });
  });

  it("does not speak of a moment that is over", () => {
    expect(timeRule({ ...front, now: at("10:40") }).text).toBe(
      "It closes at 11:15 am, so start at once.",
    );
  });

  it("says when it was open", () => {
    const [from, to] = [at("10:00"), at("11:15")];
    expect(fromTo(from, to, at("18:00"))).toBe(
      "today from 10:00 am to 11:15 am",
    );
    expect(fromTo(from, to, at("09:00", 30))).toBe(
      "on Monday from 10:00 am to 11:15 am",
    );
    expect(fromTo(from, at("10:00", 30), at("09:00", 31))).toBe(
      "on Monday from 10:00 am to yesterday, 10:00 am",
    );
  });

  it("knows a test without an own clock", () => {
    expect(timeRule({ ...front, minutes: null }).title).toBe("Until 11:15 am");
  });
});

describe("an answer in words", () => {
  const options = ["DELETE", "DROP", "TRUNCATE"];

  it("names the options that were chosen", () => {
    const question = { kind: "MULTIPLE_CHOICE" as const, options };
    expect(answerLines(question, [0, 2])).toEqual(["DELETE and TRUNCATE"]);
    expect(answerLines(question, [1])).toEqual(["DROP"]);
    expect(answerLines(question, [])).toBeNull();
    expect(answerLines(question, null)).toBeNull();
  });

  it("shows a match line by line, also with a gap", () => {
    const question = {
      kind: "MATCH" as const,
      left: ["Only customers with an order", "All customers"],
      right: ["LEFT JOIN", "INNER JOIN"],
    };
    expect(answerLines(question, [1, null])).toEqual([
      "Only customers with an order: INNER JOIN",
      "All customers: nothing chosen",
    ]);
  });

  it("shows what fits into a blank", () => {
    const question = { kind: "BLANKS" as const };
    expect(answerLines(question, ["foreign", ""])).toEqual([
      "foreign, nothing",
    ]);
    expect(
      answerLines(question, { accepted: [["colour", "color"], ["2"]] }),
    ).toEqual(["colour or color, 2"]);
  });
});

describe("the record in short", () => {
  const entry = (kind: LogEntry["kind"], more = {}): LogEntry => ({
    at: at("10:21").toISOString(),
    kind,
    ...more,
  });

  it("says what, how often and how long", () => {
    expect(
      noticedFacts([
        entry("started"),
        entry("left"),
        entry("returned", { seconds: 40 }),
        entry("left"),
        entry("returned", { seconds: 5 }),
        entry("offline", { seconds: 70 }),
        entry("offline", { seconds: 65 }),
        entry("paste", { length: 212, isBlocked: true }),
      ]),
    ).toEqual([
      { name: "Left the window", value: "Twice" },
      { name: "Tried to paste", value: "Once" },
      { name: "No internet", value: "2 minutes" },
    ]);
  });

  it("is empty when there was nothing", () => {
    expect(noticedFacts([entry("started"), entry("handedIn")])).toEqual([]);
  });
});

describe("the list of questions", () => {
  it("knows what is answered and what is for later", () => {
    const question = (number: number) => ({
      number,
      part: 0,
      kind: "TEXT" as const,
      text: "Why?",
      points: 100,
    });
    expect(
      spotsOf([question(1), question(2)], { "1": "Because", "2": " " }, [2]),
    ).toEqual([
      { number: 1, part: 0, isAnswered: true, isLater: false },
      { number: 2, part: 0, isAnswered: false, isLater: true },
    ]);
  });
});

describe("the keyboard", () => {
  const press = (key: string, more = {}) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    defaultPrevented: false,
    target: { tagName: "BODY" },
    ...more,
  });

  it("chooses, goes on and marks for later", () => {
    expect(keyOf(press("2"), 4)).toEqual({ do: "choose", place: 1 });
    expect(keyOf(press("5"), 4)).toBeNull();
    expect(keyOf(press("Enter"), 4)).toEqual({ do: "next" });
    expect(keyOf(press("ArrowLeft"), 4)).toEqual({ do: "back" });
    expect(keyOf(press("B"), 4)).toEqual({ do: "later" });
  });

  it("stays away while somebody types or uses a shortcut", () => {
    expect(
      keyOf(press("1", { target: { tagName: "TEXTAREA" } }), 4),
    ).toBeNull();
    expect(keyOf(press("b", { ctrlKey: true }), 4)).toBeNull();
    expect(
      keyOf(press("Enter", { target: { tagName: "BUTTON" } }), 4),
    ).toBeNull();
    const inEditor = { tagName: "DIV", closest: () => ({}) };
    expect(keyOf(press("b", { target: inEditor }), 4)).toBeNull();
  });
});
