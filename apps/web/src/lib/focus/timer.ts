import type { DayKey } from "@tutly/utils/engagement";
import { randomKey } from "@/lib/idempotency-key";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { Change, Changes, FocusSession } from "../planner/types";

export const LENGTHS = [15, 25, 45, 60];
export const BREAKS = [5, 10];
export const MORE_MINUTES = 5;

const SEC = 1000;
const MINUTE_MS = 60 * SEC;
const MOST_SEC = 4 * 60 * 60;
/** The offer to go on stays this long after the break. */
const READY_MS = 30 * MINUTE_MS;
/** Nobody comes back to a pause that is this old. */
const LONGEST_PAUSE_MS = 3 * 60 * MINUTE_MS;

type SessionChange = Change<"sessions">;

/** A session that has its times, as every stored one does. */
export type Started = FocusSession & { startedAt: Date; endsAt: Date };

const isStarted = (session: FocusSession): session is Started =>
  session.startedAt !== null && session.endsAt !== null;

const secondsBetween = (from: Date, to: Date) =>
  (to.getTime() - from.getTime()) / SEC;
const plusSec = (at: Date, sec: number) => new Date(at.getTime() + sec * SEC);

/** What is left of the work, below zero once it is over. */
const leftOf = ({ endsAt, pausedAt }: Started, now: Date) =>
  secondsBetween(pausedAt ?? now, endsAt);

/** The work that was done, without pauses. */
export const workedSec = (session: Started, now: Date) =>
  Math.max(0, session.lengthSec - Math.max(0, leftOf(session, now)));

const minutesOf = (sec: number) => Math.floor(sec / 60);

export type Phase =
  | "RUNS"
  | "PAUSED"
  /** The break after it. */
  | "REST"
  /** The break is over, and nothing begins by itself. */
  | "READY";

export interface Timer {
  session: Started;
  phase: Phase;
  leftSec: number;
  /** 0 to 1: the ring fills. */
  share: number;
  /** When the work or the break is over; `null` while nothing moves. */
  until: Date | null;
}

/** The last one that was started, unless it is closed. */
export function openSession(sessions: readonly FocusSession[]): Started | null {
  const last = sessions
    .filter(isStarted)
    .reduce<Started | null>(
      (latest, one) =>
        latest && latest.startedAt >= one.startedAt ? latest : one,
      null,
    );
  return last?.closedAt ? null : last;
}

const restEndOf = ({ endsAt, restSec }: Started) => plusSec(endsAt, restSec);

/** The question waits, but not until tomorrow. */
const isOnScreen = (session: Started, now: Date) =>
  session.answeredAt
    ? now.getTime() < restEndOf(session).getTime() + READY_MS
    : dayKeyOf(now) === dayKeyOf(session.endsAt) || now < restEndOf(session);

/** The one that is on the screen. */
export function timerOf(
  sessions: readonly FocusSession[],
  now: Date,
): Timer | null {
  const session = openSession(sessions);
  if (!session) return null;
  const { pausedAt, endsAt, lengthSec, restSec } = session;

  // The clock of a page is a little behind right after a start.
  const left = Math.min(lengthSec, leftOf(session, now));
  if (left > 0) {
    return {
      session,
      phase: pausedAt ? "PAUSED" : "RUNS",
      leftSec: Math.ceil(left),
      share: 1 - left / lengthSec,
      until: pausedAt ? null : endsAt,
    };
  }
  const restEnds = restEndOf(session);
  const rest = secondsBetween(now, restEnds);
  if (rest > 0) {
    return {
      session,
      phase: "REST",
      leftSec: Math.ceil(rest),
      share: 1 - rest / restSec,
      until: restEnds,
    };
  }
  if (!isOnScreen(session, now)) return null;
  return { session, phase: "READY", leftSec: lengthSec, share: 0, until: null };
}

// ─── What one can do ────────────────────────────────────────────────────────

const change = (
  { id }: FocusSession,
  set: SessionChange["set"],
): SessionChange => ({ id, set });

/** Keeps the minutes. Less than one was a slip of the finger. */
function endOf(session: Started, now: Date): SessionChange {
  if (leftOf(session, now) <= 0) return change(session, { closedAt: now });
  const lengthSec = Math.round(workedSec(session, now));
  if (lengthSec < 60) return change(session, { deletedAt: now });
  return change(session, {
    lengthSec,
    endsAt: session.pausedAt ?? now,
    pausedAt: null,
    closedAt: now,
  });
}

export interface Task {
  forId: string;
  title: string;
  trackerId: string | null;
}

export interface Lengths {
  minutes: number;
  rest: number;
}

/** Ends the one that runs, because there is only one. */
function begin(
  current: Timer | null,
  { forId, title, trackerId }: Task,
  lengths: Pick<FocusSession, "lengthSec" | "restSec" | "roomId">,
  now: Date,
): Changes {
  const session: SessionChange = {
    id: randomKey(),
    set: {
      forId,
      title,
      trackerId,
      startedAt: now,
      endsAt: plusSec(now, lengths.lengthSec),
      ...lengths,
    },
  };
  return {
    sessions: [...(current ? [endOf(current.session, now)] : []), session],
  };
}

export const start = (
  current: Timer | null,
  task: Task,
  { minutes, rest }: Lengths,
  now: Date,
): Changes =>
  begin(
    current,
    task,
    { lengthSec: minutes * 60, restSec: rest * 60, roomId: null },
    now,
  );

/** The round of everybody in a room. */
export interface Round {
  roomId: string;
  endsAt: Date;
  restSec: number;
}

/** What is left of a round. Less than a minute is not worth it. */
export function joinRound(
  current: Timer | null,
  task: Task,
  { roomId, endsAt, restSec }: Round,
  now: Date,
): Changes {
  const lengthSec = Math.round(secondsBetween(now, endsAt));
  if (lengthSec < 60) return {};
  return begin(current, task, { lengthSec, restSec, roomId }, now);
}

/** The round is over earlier than planned. The break begins for all. */
export function cutRound(
  { session }: Timer,
  restSec: number,
  now: Date,
): Changes {
  const lengthSec = Math.round(workedSec(session, now));
  if (lengthSec < 60) return { sessions: [endOf(session, now)] };
  return {
    sessions: [
      change(session, { lengthSec, restSec, endsAt: now, pausedAt: null }),
    ],
  };
}

export const pause = ({ session, phase }: Timer, now: Date): Changes =>
  phase === "RUNS" ? { sessions: [change(session, { pausedAt: now })] } : {};

/** The pause moves the end. */
export function goOn({ session }: Timer, now: Date): Changes {
  const { pausedAt, endsAt } = session;
  if (!pausedAt) return {};
  const paused = secondsBetween(pausedAt, now);
  return {
    sessions: [
      change(session, { pausedAt: null, endsAt: plusSec(endsAt, paused) }),
    ],
  };
}

export function addTime({ session, phase }: Timer): Changes {
  const { endsAt, lengthSec } = session;
  const more = Math.min(MORE_MINUTES * 60, MOST_SEC - lengthSec);
  const isOver = phase === "REST" || phase === "READY";
  if (isOver || more <= 0) return {};
  return {
    sessions: [
      change(session, {
        endsAt: plusSec(endsAt, more),
        lengthSec: lengthSec + more,
      }),
    ],
  };
}

export const end = ({ session }: Timer, now: Date): Changes => ({
  sessions: [endOf(session, now)],
});

/** The break was long enough. */
export const endRest = ({ session }: Timer, now: Date): Changes => ({
  sessions: [
    change(session, {
      restSec: Math.max(0, Math.floor(secondsBetween(session.endsAt, now))),
    }),
  ],
});

export const answer = ({ session }: Timer, now: Date): Changes => ({
  sessions: [change(session, { answeredAt: now })],
});

// ─── What is left to do when one comes back ─────────────────────────────────

/**
 * Ends a pause that nobody comes back to, and adds the minutes to the tracker.
 * Every device makes the same rows, so it does no harm when two of them do it.
 */
export function settle(sessions: readonly FocusSession[], now: Date): Changes {
  const changes: SessionChange[] = [];
  const entries: Change<"entries">[] = [];
  const open = openSession(sessions);
  if (
    open &&
    !open.pausedAt &&
    leftOf(open, now) <= 0 &&
    !isOnScreen(open, now)
  )
    changes.push(change(open, { closedAt: now }));
  for (const session of sessions.filter(isStarted)) {
    const { pausedAt, trackerId, countedAt } = session;
    if (pausedAt) {
      if (now.getTime() - pausedAt.getTime() > LONGEST_PAUSE_MS)
        changes.push(endOf(session, now));
      continue;
    }
    if (!trackerId || countedAt || leftOf(session, now) > 0) continue;
    changes.push(change(session, { countedAt: now }));
    const amount = minutesOf(session.lengthSec);
    if (amount === 0) continue;
    entries.push({
      id: `${trackerId}:focus:${session.id}`,
      set: {
        trackerId,
        itemId: null,
        day: dayKeyOf(session.startedAt),
        amount,
      },
    });
  }
  return { sessions: changes, entries };
}

// ─── What was done ──────────────────────────────────────────────────────────

/** Minutes for one thing, with those of the timer that runs. */
export const minutesFor = (
  sessions: readonly FocusSession[],
  forId: string,
  now: Date,
): number =>
  sessions
    .filter(isStarted)
    .filter((session) => session.forId === forId)
    .reduce((sum, session) => sum + minutesOf(workedSec(session, now)), 0);

export interface DoneSession {
  id: string;
  title: string;
  startedAt: Date;
  minutes: number;
}

const isOver = (session: Started, now: Date) =>
  !session.pausedAt && leftOf(session, now) <= 0;

/** The sessions that are over, the last one first. */
export const doneOn = (
  sessions: readonly FocusSession[],
  day: DayKey,
  now: Date,
): DoneSession[] =>
  sessions
    .filter(isStarted)
    .filter(
      (session) => dayKeyOf(session.startedAt) === day && isOver(session, now),
    )
    .map(({ id, title, startedAt, lengthSec }) => ({
      id,
      title,
      startedAt,
      minutes: minutesOf(lengthSec),
    }))
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

/** Like the list of the day, without the one that runs. */
export function sumSince(
  sessions: readonly FocusSession[],
  from: DayKey,
  now: Date,
  until: DayKey = dayKeyOf(now),
): { minutes: number; days: number } {
  const days = new Set<DayKey>();
  let minutes = 0;
  for (const session of sessions.filter(isStarted)) {
    const day = dayKeyOf(session.startedAt);
    const worked = isOver(session, now) ? minutesOf(session.lengthSec) : 0;
    if (day < from || day > until || worked === 0) continue;
    minutes += worked;
    days.add(day);
  }
  return { minutes, days: days.size };
}
