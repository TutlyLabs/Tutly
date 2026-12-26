const MINUTE = 60_000;

/** For the last answer that is still on its way when the time is over. */
export const GRACE_SECONDS = 10;

export interface Times {
  opensAt: Date;
  closesAt: Date;
  /** Each student's own time. Without it everybody has until the end. */
  minutes: number | null;
}

/** Extra minutes also count after the test has closed for everyone else. */
export function endFor(times: Times, startedAt: Date, extraMinutes = 0): Date {
  const { closesAt, minutes } = times;
  const own =
    minutes === null
      ? closesAt.getTime()
      : Math.min(startedAt.getTime() + minutes * MINUTE, closesAt.getTime());
  return new Date(own + extraMinutes * MINUTE);
}

export const isOver = (endsAt: Date, now: Date) =>
  now.getTime() > endsAt.getTime() + GRACE_SECONDS * 1000;

export type TestStage =
  /** Not open yet. */
  | "soon"
  | "open"
  | "writing"
  | "handedIn"
  /** Closed without having started. */
  | "missed";

export function stageOf(
  times: Times,
  sitting: { endsAt: Date; isHandedIn: boolean } | null,
  now: Date,
): TestStage {
  if (sitting)
    return sitting.isHandedIn || isOver(sitting.endsAt, now)
      ? "handedIn"
      : "writing";
  if (now < times.opensAt) return "soon";
  return now < times.closesAt ? "open" : "missed";
}
