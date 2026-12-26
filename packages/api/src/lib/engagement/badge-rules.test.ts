import { describe, expect, it } from "vitest";

import type { Mark } from "@tutly/utils/engagement";
import {
  addDays,
  BADGE_IDS,
  BADGES,
  earnedText,
  isPremium,
  levelOf,
  nextStep,
  openText,
} from "@tutly/utils/engagement";

import type { Attempt, BadgeFacts, EarnedBadges } from "./badge-rules";
import { mergeBadges, tallyBadges } from "./badge-rules";

const TODAY = "2026-12-16";
const NOW = new Date(`${TODAY}T12:00:00+05:30`);
const at = (day: string) => new Date(`${day}T12:00:00+05:30`);
const mark = (score: number, source: string | null = null): Mark => ({
  score,
  maxScore: 10,
  source,
});
const attempt = (
  day: string,
  score?: number,
  hasPassedAll: boolean | null = null,
  source: string | null = null,
): Attempt => ({
  at: at(day),
  marks: score === undefined ? [] : [mark(score, source)],
  hasPassedAll,
});
const work = (
  id: string,
  attempts: Attempt[],
  dueDate: string | null = null,
) => ({ id, courseId: "c1", dueDate: dueDate ? at(dueDate) : null, attempts });

const course = (assignments: number, offers = false) => ({
  id: "c1",
  title: "Web",
  assignments,
  hasSecondTry: offers,
  hasTests: offers,
});

const NOTHING: BadgeFacts = {
  work: [],
  courses: [course(6)],
  activeDays: [],
  joinedOn: "2026-06-01",
  bestRunWeeks: 0,
  league: [],
  cameBackOn: null,
  finished: [],
};
const tally = (facts: Partial<BadgeFacts>) =>
  tallyBadges({ ...NOTHING, ...facts }, TODAY);
const earn = (facts: Partial<BadgeFacts>, stored: EarnedBadges = {}) =>
  mergeBadges(stored, tally(facts), NOW);

describe("badges", () => {
  it("shows a new student what comes first, and nothing impossible", () => {
    const tallies = tally({ joinedOn: "2026-12-14" });
    expect(earn({}).badges).toEqual({});
    expect(tallies.get("first")).toMatchObject({ have: 0, need: 1 });
    expect(tallies.get("start")).toMatchObject({ have: 0, need: 3 });
    // No due dates, no league, no certificate: nobody waits for those.
    for (const id of ["onTime", "early", "top3", "gold", "finished"] as const)
      expect(tallies.has(id)).toBe(false);
    // One attempt each and no tests, as in most courses.
    for (const id of ["better", "tests", "firstTime"] as const) {
      expect(tallies.has(id)).toBe(false);
      expect(tally({ courses: [course(6, true)] }).has(id)).toBe(true);
    }
    // The first two weeks are over for everyone else.
    expect(tally({}).has("start")).toBe(false);
  });

  it("counts marks by people, tests by our own runner", () => {
    const tallies = tally({
      work: [
        work("a", [attempt("2026-10-01", 9)]),
        work("b", [attempt("2026-10-02", 10, true, "runner-orchestrator")]),
        work("c", [attempt("2026-10-03", 10, null, "tests")]),
        work("d", [attempt("2026-10-04", 8, false)]),
      ],
    });
    expect(tallies.get("top")).toMatchObject({ have: 1, need: 5 });
    expect(tallies.get("tests")).toMatchObject({ have: 1 });
    expect(tallies.get("firstTime")).toMatchObject({ have: 1 });
    expect(tallies.get("feedback")?.at).toEqual(at("2026-10-01"));
  });

  it("knows a better second try, and going back to the first one", () => {
    const facts = {
      work: [
        work("a", [attempt("2026-10-01", 5), attempt("2026-10-05", 7)]),
        work("b", [attempt("2026-10-02", 5), attempt("2026-10-06", 6)]),
      ],
    };
    expect(tally(facts).get("better")).toMatchObject({ have: 1 });
    expect(earn(facts).badges.firstAgain?.at).toBe(
      at("2026-10-05").toISOString(),
    );
  });

  it("reads due dates only where there are some", () => {
    const tallies = tally({
      work: [
        work("a", [attempt("2026-10-01")], "2026-10-03"),
        work("b", [attempt("2026-10-04")], "2026-10-04"),
        work("c", [attempt("2026-10-30")], "2026-10-04"),
        work("d", [attempt("2026-10-30")]),
      ],
    });
    expect(tallies.get("onTime")).toMatchObject({ have: 2, need: 10 });
    expect(tallies.get("early")).toMatchObject({ have: 1, need: 3 });
    expect(tallies.get("late")).toMatchObject({ have: 1 });
  });

  it("dates a badge by the work that reached the step", () => {
    const days = Array.from({ length: 30 }, (_, i) => addDays("2026-10-01", i));
    expect(earn({ activeDays: days }).badges.days).toEqual({
      count: 25,
      at: at("2026-10-25").toISOString(),
      course: null,
      isSeen: true,
    });
  });

  it("keeps what was earned when a course grows or work is removed", () => {
    const all = Array.from({ length: 4 }, (_, i) =>
      work(`w${i}`, [attempt(`2026-10-0${i + 1}`)]),
    );
    const small = [course(4)];
    const { badges } = earn({ work: all, courses: small });
    expect(badges.every).toMatchObject({ count: 1, course: "Web" });

    const later = earn({ work: all.slice(1) }, badges);
    expect(later.hasChanged).toBe(false);
    expect(later.badges).toEqual(badges);
    // Two assignments are no course to be half through.
    const tiny = [course(2)];
    expect(tally({ work: all.slice(0, 1), courses: tiny }).has("half")).toBe(
      false,
    );
  });

  it("is news only when it just happened, and again with the next step", () => {
    const top = (count: number, day: string) =>
      Array.from({ length: count }, (_, i) =>
        work(`w${i}`, [attempt(i === count - 1 ? day : "2026-09-01", 10)]),
      );
    expect(earn({ work: top(1, "2026-10-01") }).badges.top?.isSeen).toBe(true);
    const first = earn({ work: top(1, "2026-12-15") }).badges;
    expect(first.top).toMatchObject({ count: 1, isSeen: false });
    const seen = { top: { ...first.top!, isSeen: true } };
    expect(earn({ work: top(4, "2026-12-16") }, seen).badges.top).toEqual(
      seen.top,
    );
    expect(earn({ work: top(5, "2026-12-16") }, seen).badges.top).toMatchObject(
      { count: 5, isSeen: false },
    );
  });

  it("counts league weeks and the way up to Gold", () => {
    const { badges } = earn({
      league: [
        { weekKey: "2026-11-02", place: 2, tier: 2 },
        { weekKey: "2026-11-09", place: null, tier: 2 },
        { weekKey: "2026-11-16", place: 7, tier: 3 },
      ],
    });
    expect(badges.top3).toMatchObject({ count: 1 });
    expect(badges.gold?.at).toBe(at("2026-11-22").toISOString());
  });
});

describe("the words of badges", () => {
  it("fills in every place, for one and for many", () => {
    for (const id of BADGE_IDS) {
      for (const count of [1, 5]) {
        const text = earnedText(id, { count, course: "Web" });
        expect(text).not.toMatch(/[#{}]/);
        expect(text.length).toBeGreaterThan(8);
      }
      expect(openText(id, { left: 1, course: "Web" })).not.toMatch(/[{}]/);
      expect(BADGES[id].name.length).toBeLessThan(24);
    }
    expect(openText("half", { left: 5, course: null })).toBe(
      "5 more assignments",
    );
    expect(nextStep("top", 15)).toBe("40 assignments");
    expect(nextStep("better", 1)).toBe("3 times");
    expect(nextStep("top", 40)).toBeNull();
    expect(nextStep("gold", 1)).toBeNull();
    expect(earnedText("top", { count: 1 })).toBe(
      "90% or more on an assignment",
    );
    expect(openText("days", { left: 1 })).toBe("1 more active day");
    expect(openText("streak", { left: 2 })).toBe("2 more weeks without a gap");
  });

  it("gets richer from the third step", () => {
    expect([1, 5, 15, 40].map((count) => isPremium("top", count))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(isPremium("first", 1)).toBe(false);
  });

  it("makes every level ten points longer than the one before", () => {
    expect(levelOf(0)).toEqual({ level: 1, startsAt: 0, nextAt: 10 });
    expect(levelOf(9).level).toBe(1);
    expect(levelOf(10)).toEqual({ level: 2, startsAt: 10, nextAt: 30 });
    expect(levelOf(738)).toEqual({ level: 12, startsAt: 660, nextAt: 780 });
    expect(levelOf(780).level).toBe(13);
    expect(levelOf(-5).level).toBe(1);
  });
});
