export const BADGE_GROUPS = [
  "First steps",
  "Good work",
  "Keeping at it",
  "Courses",
  "You and others",
  "Surprises",
] as const;

interface BadgeInfo {
  group: (typeof BADGE_GROUPS)[number];
  name: string;
  /** The picture, a file name. */
  object: string;
  /** What it was earned for. `#` is the count, `{course}` the course. */
  earned: string;
  /** The same for a count of one, where `earned` would read badly. */
  once?: string;
  /** What is still missing. `{left}` is a number. */
  open: string;
  /** Counts at which the badge gets richer. Without them it is there or not. */
  steps?: readonly number[];
  /** What is counted from step to step. */
  unit?: string;
}

/**
 * Only what records can prove. The order is the order on the wall. A badge that
 * was earned stays, so changing a rule here takes nothing away.
 */
export const BADGES = {
  first: {
    group: "First steps",
    name: "First assignment",
    object: "file-text",
    earned: "Handed in your first assignment",
    open: "Hand in one assignment",
  },
  feedback: {
    group: "First steps",
    name: "First feedback",
    object: "chat-text",
    earned: "A mentor marked your work for the first time",
    open: "Comes when a mentor marks your work",
  },
  tests: {
    group: "First steps",
    name: "All tests passed",
    object: "tick",
    earned: "Passed every test of an assignment",
    open: "Pass every test of one assignment",
  },
  start: {
    group: "First steps",
    name: "Good start",
    object: "play",
    earned: "Active on 3 days in your first 2 weeks",
    open: "{left} more active days in your first 2 weeks",
  },
  top: {
    group: "Good work",
    name: "Top marks",
    object: "file-fav",
    steps: [1, 5, 15, 40],
    unit: "assignments",
    earned: "90% or more on # assignments",
    once: "90% or more on an assignment",
    open: "Get 90% or more on one assignment",
  },
  better: {
    group: "Good work",
    name: "Better second try",
    object: "pencil",
    steps: [1, 3, 10],
    earned: "20% better at the second attempt, # times",
    once: "20% better at the second attempt",
    open: "Do 20% better at a second attempt",
  },
  firstTime: {
    group: "Good work",
    name: "Passed first time",
    object: "target",
    steps: [1, 5, 15],
    earned: "All tests passed at the first attempt, # times",
    once: "All tests passed at the first attempt",
    open: "Pass all tests at the first attempt",
  },
  early: {
    group: "Good work",
    name: "Handed in early",
    object: "clock",
    steps: [3, 10, 25],
    unit: "assignments",
    earned: "2 days early on # assignments",
    open: "{left} more assignments 2 days early",
  },
  streak: {
    group: "Keeping at it",
    name: "Study streak",
    object: "fire",
    steps: [4, 10, 20, 40],
    unit: "weeks",
    earned: "# weeks without a gap",
    open: "{left} more weeks without a gap",
  },
  days: {
    group: "Keeping at it",
    name: "Study days",
    object: "notebook",
    steps: [25, 50, 100, 250],
    unit: "days",
    earned: "Active on # days",
    open: "{left} more active days",
  },
  onTime: {
    group: "Keeping at it",
    name: "On time",
    object: "calender",
    steps: [10, 25, 50, 100],
    unit: "assignments",
    earned: "# assignments handed in on time",
    open: "{left} more assignments on time",
  },
  back: {
    group: "Keeping at it",
    name: "Welcome back",
    object: "takeaway-cup",
    earned: "Went on after a break",
    open: "",
  },
  late: {
    group: "Keeping at it",
    name: "Late, but done",
    object: "file-plus",
    steps: [1, 3, 10],
    unit: "assignments",
    earned: "# assignments finished 2 weeks after the due date",
    once: "Finished an assignment 2 weeks after the due date",
    open: "",
  },
  half: {
    group: "Courses",
    name: "Half of a course",
    object: "chart",
    earned: "Half of the assignments of {course}",
    open: "{left} more assignments in {course}",
  },
  every: {
    group: "Courses",
    name: "Every assignment done",
    object: "fav-folder",
    earned: "All assignments of {course}",
    open: "{left} more assignments in {course}",
  },
  finished: {
    group: "Courses",
    name: "Course finished",
    object: "flag",
    earned: "Finished {course}",
    open: "",
  },
  top3: {
    group: "You and others",
    name: "Top 3 of the week",
    object: "trophy",
    steps: [1, 5, 15],
    unit: "weeks",
    earned: "In the top 3 of the league in # weeks",
    once: "Finished a week in the top 3 of the league",
    open: "Finish a week in the top 3 of your league",
  },
  gold: {
    group: "You and others",
    name: "Gold league",
    object: "league",
    earned: "Reached the Gold league",
    open: "Move up until you are in the Gold league",
  },
  many: {
    group: "Surprises",
    name: "42 assignments",
    object: "copy",
    earned: "Handed in your 42nd assignment",
    open: "",
  },
  firstAgain: {
    group: "Surprises",
    name: "Back to the first one",
    object: "backward",
    earned: "A better mark on your very first assignment",
    open: "",
  },
} as const satisfies Record<string, BadgeInfo>;

export type BadgeId = keyof typeof BADGES;
export const BADGE_IDS = Object.keys(BADGES) as [BadgeId, ...BadgeId[]];

const infoOf = (id: BadgeId): BadgeInfo => BADGES[id];

/** Counts at which a badge changes, `[1]` for one that is there or not. */
export const badgeSteps = (id: BadgeId) => infoOf(id).steps ?? [1];

/** "40 assignments", or nothing after the last step. */
export function nextStep(id: BadgeId, count: number): string | null {
  const next = badgeSteps(id).find((step) => step > count);
  return next ? `${next} ${infoOf(id).unit ?? "times"}` : null;
}

export const isSurprise = (id: BadgeId) => infoOf(id).group === "Surprises";

/** The black and gold picture, from the third step. */
export const isPremium = (id: BadgeId, count: number) =>
  count >= (badgeSteps(id)[2] ?? Infinity);

/** The line under an earned badge. */
export function earnedText(
  id: BadgeId,
  { count, course }: { count: number; course?: string | null },
): string {
  const { earned, once } = infoOf(id);
  return (count === 1 && once ? once : earned)
    .replace("#", String(count))
    .replace("{course}", course ?? "a course");
}

/** What is still missing for a badge. Without a course it is not named. */
export function openText(
  id: BadgeId,
  { left, course }: { left: number; course?: string | null },
): string {
  const text = infoOf(id)
    .open.replace("{left}", String(left))
    .replace(/ in \{course\}/, course ? ` in ${course}` : "");
  return left === 1 ? text.replace(/\b(day|week|assignment)s\b/, "$1") : text;
}

const LEVEL_STEP = 5;
/** Points at which a level begins: 0, 10, 30, 60, 100, ... */
const levelAt = (level: number) => LEVEL_STEP * level * (level - 1);

/** Every level takes ten points more than the one before. */
export function levelOf(points: number): {
  level: number;
  startsAt: number;
  nextAt: number;
} {
  const earned = Math.max(0, points);
  const level = Math.floor(
    (1 + Math.sqrt(1 + (4 * earned) / LEVEL_STEP)) / 2 + 1e-9,
  );
  return { level, startsAt: levelAt(level), nextAt: levelAt(level + 1) };
}
