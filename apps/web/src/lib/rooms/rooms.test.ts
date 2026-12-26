import { describe, expect, it } from "vitest";

import type { FocusSession } from "../planner/types";
import type { Timer } from "../focus/timer";
import { cutRound, joinRound, timerOf } from "../focus/timer";
import { session } from "../planner/test-kit";
import type { News } from "./line";
import { createReader } from "./line";
import {
  hereWords,
  meetWords,
  togetherWords,
  untilWords,
  usualTime,
} from "./words";

const at = (time: string) => new Date(`2026-12-26T${time}:00+05:30`);

describe("the words of a room", () => {
  it("say when they meet", () => {
    const now = at("19:48");
    expect(meetWords(at("20:00"), now)).toBe("Tonight, 8:00 pm");
    expect(meetWords(at("10:00"), at("09:00"))).toBe("Today, 10:00 am");
    const sunday = new Date("2026-12-27T10:00:00+05:30");
    expect(meetWords(sunday, now)).toBe("Tomorrow, 10:00 am");
    expect(untilWords(at("20:00"), now)).toBe("in 12 minutes");
    expect(untilWords(at("19:49"), now)).toBe("in 1 minute");
    expect(untilWords(sunday, now)).toBe("tomorrow");
  });

  it("offer an evening hour that is still to come", () => {
    expect(usualTime(at("09:00"))).toEqual(at("20:00"));
    expect(usualTime(at("20:15"))).toEqual(at("21:00"));
    expect(usualTime(at("23:10"))).toEqual(
      new Date("2026-12-27T20:00:00+05:30"),
    );
  });

  it("name who is there, and one number for all", () => {
    expect(hereWords([])).toBe("Nobody is here now");
    expect(hereWords(["Kabir"])).toBe("Kabir is here");
    expect(hereWords(["Kabir", "Sana"])).toBe("Kabir and Sana are here");
    expect(hereWords(["Kabir", "Sana", "Sai"])).toBe(
      "Kabir and 2 others are here",
    );
    expect(togetherWords(18 * 60 + 40, 30)).toBe("18 of 30 hours");
    expect(togetherWords(25, 30)).toBe("25 min of 30 hours");
  });
});

describe("the news of a room", () => {
  it("is read wherever a part of the stream ends", () => {
    const heard: News[] = [];
    const read = createReader((news) => heard.push(news));
    for (const part of [
      "retry: 2000\nevent: ro",
      "om\ndata:\n\n:\n\nevent: chat\nda",
      "ta:\n\nevent: other\ndata:\n\n",
    ])
      read(part);
    expect(heard).toEqual(["room", "chat"]);
  });
});

describe("the own timer in a round", () => {
  const TASK = { forId: "todo", title: "DBMS record", trackerId: null };
  const round = { roomId: "room", endsAt: at("20:00"), restSec: 300 };
  const rowsOf = (changes: ReturnType<typeof joinRound>) =>
    (changes.sessions ?? []).map(
      ({ id, set }): FocusSession => ({
        ...session({ id, startedAt: null, endsAt: null }),
        ...set,
      }),
    );

  it("lasts as long as the round of everybody", () => {
    const [own] = rowsOf(joinRound(null, TASK, round, at("19:40")));
    expect(own).toMatchObject({
      roomId: "room",
      endsAt: at("20:00"),
      lengthSec: 20 * 60,
      restSec: 300,
    });
    expect(joinRound(null, TASK, round, at("20:00"))).toEqual({});
  });

  it("ends with it when the host ends it early, and rests", () => {
    const [own] = rowsOf(joinRound(null, TASK, round, at("19:40")));
    const now = at("19:50");
    const timer = timerOf([own!], now) as Timer;
    const [cut] = cutRound(timer, 600, now).sessions!;
    const after = { ...own!, ...cut!.set };
    expect(after).toMatchObject({
      lengthSec: 600,
      endsAt: now,
      closedAt: null,
    });
    expect(timerOf([after], at("19:55"))).toMatchObject({ phase: "REST" });
  });
});
