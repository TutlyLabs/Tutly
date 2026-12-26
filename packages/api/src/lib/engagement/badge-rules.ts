import type { BadgeId, DayKey, Mark } from "@tutly/utils/engagement";
import {
  addDays,
  BADGE_IDS,
  badgeSteps,
  bestShare,
  dayKeyOf,
  daysBetween,
} from "@tutly/utils/engagement";

export interface Attempt {
  at: Date;
  marks: readonly Mark[];
  /** Whether our own test runner saw every test pass; `null` without tests. */
  hasPassedAll: boolean | null;
}

/** Everything badges are decided from. Nothing here comes from a browser. */
export interface BadgeFacts {
  /** Assignments that were handed in, attempts oldest first. */
  work: {
    id: string;
    courseId: string | null;
    dueDate: Date | null;
    attempts: Attempt[];
  }[];
  courses: {
    id: string;
    title: string;
    assignments: number;
    /** Whether any of its assignments can be handed in again. */
    hasSecondTry: boolean;
    hasTests: boolean;
  }[];
  /** Oldest first. */
  activeDays: DayKey[];
  joinedOn: DayKey | null;
  bestRunWeeks: number;
  /** Closed weeks the student could see. */
  league: { weekKey: string; place: number | null; tier: number }[];
  cameBackOn: DayKey | null;
  finished: { course: string; at: Date }[];
}

export interface Tally {
  have: number;
  need: number;
  /** When the last step was reached; `null` where only today is known. */
  at: Date | null;
  course?: string;
}

const TOP_SHARE = 0.9;
const BETTER_BY = 0.2;
const EARLY_DAYS = 2;
const LATE_DAYS = 14;
const START_DAYS = 14;
const START_ACTIVE = 3;
/** Half of a course with two assignments is no achievement. */
const SMALLEST_COURSE = 4;
const GOLD = 3;
const MANY = 42;

const fromDay = (day: DayKey | null | undefined) =>
  day ? new Date(`${day}T12:00:00+05:30`) : null;

/** A mark by a person. Tests have badges of their own. */
const isByPerson = (mark: Mark) => mark.source !== "runner-orchestrator";

const shareOf = ({ marks }: Attempt) => bestShare([marks.filter(isByPerson)]);

/** How far a student is with every badge that is possible for them. */
export function tallyBadges(
  facts: BadgeFacts,
  today: DayKey,
): Map<BadgeId, Tally> {
  const { work, courses, activeDays, joinedOn, league, finished } = facts;
  const tallies = new Map<BadgeId, Tally>();

  /** `dates` are the days on which it counted, oldest first. */
  const count = (id: BadgeId, dates: readonly (Date | null)[]) => {
    const steps = badgeSteps(id);
    const have = dates.length;
    const reached = steps.filter((step) => step <= have).slice(-1)[0];
    tallies.set(id, {
      have,
      need: steps.find((step) => step > have) ?? have,
      at: reached ? (dates[reached - 1] ?? null) : null,
    });
  };

  const handedIn = work
    .flatMap((one) => (one.attempts[0] ? [one.attempts[0].at] : []))
    .sort((a, b) => a.getTime() - b.getTime());
  const firstAt = (
    isIt: (attempt: Attempt, one: BadgeFacts["work"][number]) => boolean,
  ) =>
    work
      .flatMap((one) => {
        const found = one.attempts.find((attempt) => isIt(attempt, one));
        return found ? [found.at] : [];
      })
      .sort((a, b) => a.getTime() - b.getTime());

  count("first", handedIn.slice(0, 1));
  count("feedback", firstAt((one) => shareOf(one) !== null).slice(0, 1));
  count("tests", firstAt((one) => one.hasPassedAll === true).slice(0, 1));
  count(
    "top",
    firstAt((one) => (shareOf(one) ?? 0) >= TOP_SHARE),
  );
  count(
    "firstTime",
    firstAt((one, { attempts }) => one === attempts[0] && !!one.hasPassedAll),
  );
  count(
    "better",
    firstAt((one, { attempts }) => {
      const before = attempts[attempts.indexOf(one) - 1];
      const [then, now] = [before ? shareOf(before) : null, shareOf(one)];
      return then !== null && now !== null && now - then >= BETTER_BY - 1e-9;
    }),
  );

  // Nobody should wait for what their courses do not offer.
  const isPossible = (id: BadgeId, isOffered: boolean) => {
    if (!isOffered && tallies.get(id)?.have === 0) tallies.delete(id);
  };
  isPossible(
    "better",
    courses.some((course) => course.hasSecondTry),
  );
  isPossible(
    "tests",
    courses.some((course) => course.hasTests),
  );
  isPossible(
    "firstTime",
    courses.some((course) => course.hasTests),
  );

  if (joinedOn) {
    const until = addDays(joinedOn, START_DAYS);
    const early = activeDays.filter((day) => day >= joinedOn && day < until);
    if (early.length >= START_ACTIVE || today < until) {
      tallies.set("start", {
        have: Math.min(early.length, START_ACTIVE),
        need: START_ACTIVE,
        at: fromDay(early[START_ACTIVE - 1]),
      });
    }
  }
  count("days", activeDays.map(fromDay));
  count(
    "streak",
    Array.from({ length: facts.bestRunWeeks }, () => null),
  );
  if (facts.cameBackOn) count("back", [fromDay(facts.cameBackOn)]);

  // Most work has no due date, and then nobody should wait for these.
  const due = work.flatMap(({ dueDate, attempts }) =>
    dueDate && attempts[0]
      ? [
          {
            at: attempts[0].at,
            daysLate: daysBetween(dayKeyOf(dueDate), dayKeyOf(attempts[0].at)),
          },
        ]
      : [],
  );
  if (due.length > 0) {
    due.sort((a, b) => a.at.getTime() - b.at.getTime());
    const dates = (isIt: (days: number) => boolean) =>
      due.filter((one) => isIt(one.daysLate)).map((one) => one.at);
    count(
      "onTime",
      dates((days) => days <= 0),
    );
    count(
      "early",
      dates((days) => days <= -EARLY_DAYS),
    );
    count(
      "late",
      dates((days) => days >= LATE_DAYS),
    );
  }

  const inCourses = courses
    .filter((course) => course.assignments >= SMALLEST_COURSE)
    .map((course) => ({
      ...course,
      dates: work
        .flatMap((one) =>
          one.courseId === course.id && one.attempts[0]
            ? [one.attempts[0].at]
            : [],
        )
        .sort((a, b) => a.getTime() - b.getTime()),
    }));
  const furthest = (share: number): Tally | null => {
    const [best] = inCourses
      .map(({ title, assignments, dates }) => {
        const need = Math.ceil(assignments * share);
        const have = Math.min(dates.length, need);
        return { have, need, at: dates[need - 1] ?? null, course: title };
      })
      .sort((a, b) => b.have / b.need - a.have / a.need);
    return best ?? null;
  };
  const [half, every] = [furthest(0.5), furthest(1)];
  if (half) tallies.set("half", half);
  if (every) tallies.set("every", every);
  const [done] = finished;
  if (done)
    tallies.set("finished", {
      have: 1,
      need: 1,
      at: done.at,
      course: done.course,
    });

  if (league.length > 0) {
    const weekEnd = (weekKey: string) => fromDay(addDays(weekKey, 6));
    const weeks = [...league].sort((a, b) =>
      a.weekKey.localeCompare(b.weekKey),
    );
    count(
      "top3",
      weeks
        .filter(({ place }) => place !== null && place <= 3)
        .map(({ weekKey }) => weekEnd(weekKey)),
    );
    count(
      "gold",
      weeks
        .filter(({ tier }) => tier >= GOLD)
        .slice(0, 1)
        .map(({ weekKey }) => weekEnd(weekKey)),
    );
  }

  if (handedIn.length >= MANY) count("many", [handedIn[MANY - 1] ?? null]);
  const veryFirst = work
    .filter((one) => one.attempts.length > 1)
    .find((one) => one.attempts[0]?.at.getTime() === handedIn[0]?.getTime());
  if (veryFirst) {
    const [before, ...later] = veryFirst.attempts;
    const then = before ? shareOf(before) : null;
    const better = later.find((one) => {
      const now = shareOf(one);
      return then !== null && now !== null && now > then;
    });
    if (better) count("firstAgain", [better.at]);
  }
  return tallies;
}

export interface EarnedBadge {
  /** The highest step that was reached. */
  count: number;
  at: string;
  course: string | null;
  isSeen: boolean;
}

export type EarnedBadges = Partial<Record<BadgeId, EarnedBadge>>;

/** An old badge that is only counted now is no news. */
const NEWS_DAYS = 7;

/**
 * Adds what is new and keeps everything else, also when the record behind a
 * badge is gone or a course got more assignments.
 */
export function mergeBadges(
  stored: EarnedBadges,
  tallies: ReadonlyMap<BadgeId, Tally>,
  now: Date,
): { badges: EarnedBadges; hasChanged: boolean } {
  const badges: EarnedBadges = { ...stored };
  let hasChanged = false;
  for (const id of BADGE_IDS) {
    const tally = tallies.get(id);
    if (!tally) continue;
    const { have, need, at, course } = tally;
    const isWhole = badgeSteps(id).length === 1;
    const count = isWhole
      ? Number(have >= need && have > 0)
      : (badgeSteps(id)
          .filter((step) => step <= have)
          .slice(-1)[0] ?? 0);
    if (count <= (stored[id]?.count ?? 0)) continue;
    const earnedAt = at ?? now;
    const isNews = daysBetween(dayKeyOf(earnedAt), dayKeyOf(now)) <= NEWS_DAYS;
    badges[id] = {
      count,
      at: earnedAt.toISOString(),
      course: course ?? null,
      isSeen: !isNews,
    };
    hasChanged = true;
  }
  return { badges, hasChanged };
}
