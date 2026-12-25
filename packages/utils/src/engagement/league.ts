import type { WeekKey } from "./days";

/** From the first tier up. A tier belongs to the student, not to the group. */
export const LEAGUE_TIERS = [
  "Bronze",
  "Silver",
  "Gold",
  "Platinum",
  "Diamond",
] as const;
export type LeagueTierName = (typeof LEAGUE_TIERS)[number];

export const LEAGUE = {
  groupMax: 30,
  /** With fewer, points are shown but nobody is ranked. */
  minRanked: 5,
  /** With fewer, there are places but nobody moves up. */
  minMovingUp: 10,
  /** A college sees its league after this many weeks in a row like this. */
  opensAfterWeeks: 2,
  opensWithPlayers: 10,
  /** Weeks of points that decide who is similar. */
  recentWeeks: 4,
} as const;

/** Higher tiers open with the number of students active in a week. */
export function openTiers(activeStudents: number): number {
  if (activeStudents >= 180) return 5;
  return activeStudents >= 90 ? 4 : 3;
}

export function tierName(tier: number): LeagueTierName {
  const index = Math.min(Math.max(tier, 1), LEAGUE_TIERS.length) - 1;
  return LEAGUE_TIERS[index] ?? LEAGUE_TIERS[0];
}

/** How many places from the top move up when the week closes. */
export function placesMovingUp(ranked: number): number {
  if (ranked < LEAGUE.minMovingUp) return 0;
  return Math.min(10, Math.floor(ranked * 0.4));
}

/** Tiers start again in January and July. Compares as text with week keys. */
export function termStartOf(week: WeekKey): string {
  const [year = "", month = ""] = week.split("-");
  return `${year}-${Number(month) <= 6 ? "01" : "07"}`;
}
