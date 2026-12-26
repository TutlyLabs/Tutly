import { randomInt } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Given, LogEntry, TestStage } from "@tutly/utils/papers";
import { resolveClientIp } from "@tutly/auth/client-ip";
import { Prisma } from "@tutly/db/client";
import {
  deviceOf,
  drawPaper,
  endFor,
  GRACE_SECONDS,
  isOver,
  stageOf,
} from "@tutly/utils/papers";

import type { Changes, Seat } from "../../schemas/papers";
import type { TRPCContext } from "../../trpc";
import type { Test } from "./access";
import type { HandedIn, Sitting, StoredSitting, Work } from "./sitting";
import type { ShownQuestion } from "./view";
import { withLock } from "../idempotency";
import { requireTestToWrite } from "./access";
import { liveTest } from "./live";
import { closeAndMark, markSittings } from "./mark";
import { isInNetworks } from "./network";
import { loadAsked, loadExerciseTitles, questionIdsOf } from "./questions";
import {
  entryOf as entry,
  findSitting,
  handedIn,
  sqlJson,
  sqlTime,
  withEntries,
} from "./sitting";
import { showParts, showQuestions } from "./view";

const STEPS = 2 ** 47;
const random = () => randomInt(STEPS) / STEPS;

export interface OpenPaper {
  sittingId: string;
  title: string;
  /** The clock of the server. The browser only shows the difference. */
  now: Date;
  endsAt: Date;
  parts: (string | null)[];
  questions: ShownQuestion[];
  answers: Record<string, Given | null>;
  later: number[];
  watch: {
    leaving: boolean;
    fullScreen: boolean;
    noPaste: boolean;
    oneDevice: boolean;
  };
  messages: { at: string; text: string }[];
}

export type Entered =
  | { state: "WRITING"; paper: OpenPaper }
  | {
      state:
        | "SOON"
        | "MISSED"
        | "HANDED_IN"
        | "OTHER_NETWORK"
        /** Open on another device, and only one is allowed. */
        | "WAITS_FOR_TEACHER";
    };

const CLOSED: Record<Exclude<TestStage, "open" | "writing">, Entered> = {
  soon: { state: "SOON" },
  missed: { state: "MISSED" },
  handedIn: { state: "HANDED_IN" },
};

const watchFor = ({ paper }: Test, username: string) => ({
  leaving: paper.watch.leaving && !paper.needs[username]?.ignoreLeaving,
  fullScreen: paper.watch.fullScreen,
  noPaste: paper.watch.noPaste,
  oneDevice: paper.watch.oneDevice,
});

/**
 * Starts the test, or goes on with it: after a reload, a crash, or on another
 * machine. Time never stops and never starts again.
 */
export async function enterTest(
  ctx: TRPCContext,
  { testId, seat }: { testId: string; seat: Seat },
): Promise<Entered> {
  const { user, test, times, enrolment } = await requireTestToWrite(
    ctx,
    testId,
  );
  const { paper } = test;
  const now = new Date();
  const device = deviceOf(ctx.headers.get("user-agent"));
  const inNetwork = isInNetworks(
    resolveClientIp(ctx.headers),
    paper.watch.networks,
  );

  const early = stageOf(times, null, now);
  if (early === "soon") return CLOSED.soon;
  const [questions, exercises] = await Promise.all([
    loadAsked(ctx.db, questionIdsOf(paper)),
    loadExerciseTitles(ctx.db, testId),
  ]);

  const entered = await withLock(
    ctx.db,
    ["sitting", test.id, user.id],
    async (tx): Promise<Entered | { sitting: StoredSitting }> => {
      const known = await findSitting(tx, test.id, user.username);
      const stage = stageOf(times, known, now);
      if (stage !== "open" && stage !== "writing") return CLOSED[stage];

      if (!known) {
        if (!inNetwork) return { state: "OTHER_NETWORK" };
        const extraMinutes = paper.needs[user.username]?.extraMinutes ?? 0;
        const sitting: Sitting = {
          drawn: drawPaper(paper, questions, random),
          seat,
          extraMinutes,
          log: [entry(now, "started", { device })],
          left: 0,
        };
        await tx.submission.create({
          data: {
            attachmentId: test.id,
            enrolledUserId: enrolment.id,
            status: "IN_PROGRESS",
            createdAt: now,
            editTime: endFor(times, now, extraMinutes),
            data: { answers: {}, later: [] } satisfies Work,
            sitting: sitting as unknown as Prisma.InputJsonObject,
          },
          select: { id: true },
        });
        const sat = await findSitting(tx, test.id, user.username);
        if (!sat) throw new Error("A new sitting cannot be read");
        return { sitting: sat };
      }

      const { seat: before, log } = known.sitting;
      const isSameDevice = !before || before.device === seat.device;
      // The same page asks twice when an answer got lost on the way.
      if (
        inNetwork &&
        before?.device === seat.device &&
        before.tab === seat.tab
      )
        return { sitting: known };
      const refused = !inNetwork
        ? ("OTHER_NETWORK" as const)
        : paper.watch.oneDevice && !isSameDevice
          ? ("WAITS_FOR_TEACHER" as const)
          : null;
      const kind = !inNetwork
        ? "otherNetwork"
        : refused
          ? "waitsForTeacher"
          : isSameDevice
            ? "reopened"
            : "otherDevice";
      // Asking again every few seconds is still one event.
      const isNews = !refused || log[log.length - 1]?.kind !== kind;
      if (refused && !isNews) return { state: refused };
      await tx.$executeRaw`
        update submission s
        set "updatedAt" = ${sqlTime(now)},
          sitting = ${withEntries(
            [entry(now, kind, { device })],
            refused ? {} : { seat },
          )}
        where s.id = ${known.id}`;
      return refused ? { state: refused } : { sitting: known };
    },
  );

  if ("state" in entered) {
    if (entered.state === "HANDED_IN")
      await closeAndMark(ctx.db, { testId: test.id });
    return entered;
  }
  const { sitting } = entered;
  return {
    state: "WRITING",
    paper: {
      sittingId: sitting.id,
      title: test.title,
      now,
      endsAt: sitting.endsAt,
      parts: showParts(paper),
      questions: showQuestions(
        paper,
        sitting.sitting.drawn,
        questions,
        exercises,
      ),
      ...sitting.work,
      watch: watchFor(test, user.username),
      messages: paper.messages,
    },
  };
}

export type Saved =
  | {
      state: "SAVED";
      now: Date;
      endsAt: Date;
      messages: { at: string; text: string }[];
    }
  | { state: "HANDED_IN"; handedIn: HandedIn }
  /** Goes on in another window or on another device. */
  | { state: "ELSEWHERE" };

/**
 * One statement decides: the right student, the right window, and before the
 * end. So neither a late request nor an old tab can change anything.
 */
async function write(
  db: Db,
  input: {
    sittingId: string;
    username: string;
    tab: string;
    now: Date;
    changes: Omit<Changes, "events">;
    entries: LogEntry[];
    handIn: boolean;
  },
) {
  const { now, changes, entries, handIn } = input;
  const set = [Prisma.sql`"updatedAt" = ${sqlTime(now)}`];
  if (changes.answers || changes.later) {
    set.push(Prisma.sql`data = s.data || jsonb_build_object(
      'answers', (s.data->'answers') || ${sqlJson(changes.answers ?? {})},
      'later', ${changes.later ? sqlJson(changes.later) : Prisma.sql`s.data->'later'`})`);
  }
  if (entries.length > 0) {
    set.push(Prisma.sql`sitting = ${withEntries(entries)}`);
  }
  if (handIn) {
    set.push(
      Prisma.sql`status = 'SUBMITTED', "submissionDate" = ${sqlTime(now)}`,
    );
  }
  const latest = new Date(now.getTime() - GRACE_SECONDS * 1000);
  const [row] = await db.$queryRaw<{ endsAt: Date; testId: string }[]>`
    update submission s set ${Prisma.join(set)}
    from "EnrolledUsers" e
    where s.id = ${input.sittingId} and e.id = s."enrolledUserId"
      and e.username = ${input.username} and s.status = 'IN_PROGRESS'
      and s."editTime" >= ${sqlTime(latest)}
      and s.sitting->'seat'->>'tab' = ${input.tab}
    returning s."editTime" as "endsAt", s."attachmentId" as "testId"`;
  return row ?? null;
}

/** The clock of a page follows the server, but the way there takes a moment. */
const CLOCKS_APART_MS = 5_000;

/** Saves answers, or only says that the page is still open. */
export async function saveWork(
  ctx: TRPCContext & { session: { user: { username: string } } },
  input: {
    sittingId: string;
    tab: string;
    changes: Changes;
    handIn?: boolean;
    /**
     * The page believes that the time is over. Before the end it is only a
     * save: the student may just have got more time.
     */
    isTimeOver?: boolean;
  },
): Promise<Saved> {
  const { username } = ctx.session.user;
  const { sittingId, tab, isTimeOver = false } = input;
  const { events = [], ...changes } = input.changes;
  const now = new Date();

  const own = await ctx.db.submission.findFirst({
    where: { id: sittingId, enrolledUser: { username } },
    select: { attachmentId: true, editTime: true },
  });
  if (!own)
    throw new TRPCError({ code: "NOT_FOUND", message: "Test not found" });
  const isAtTheEnd = now.getTime() >= own.editTime.getTime() - CLOCKS_APART_MS;
  const handIn = Boolean(input.handIn) && (!isTimeOver || isAtTheEnd);
  const live = await liveTest(ctx.db, own.attachmentId);
  const watchesLeaving =
    live.watchesLeaving && !live.ignoreLeaving.has(username);
  const entries: LogEntry[] = events
    .filter(
      ({ kind }) => watchesLeaving || (kind !== "left" && kind !== "returned"),
    )
    .map(({ kind, ...more }) => entry(now, kind, more));
  if (handIn) entries.push(entry(now, isTimeOver ? "timeOver" : "handedIn"));

  const saved = await write(ctx.db, {
    sittingId,
    username,
    tab,
    now,
    changes,
    entries,
    handIn,
  });
  const testId = own.attachmentId;
  const done = async (): Promise<Saved> => {
    const sitting = await findSitting(ctx.db, testId, username);
    if (!sitting) throw new Error("A sitting has disappeared");
    return { state: "HANDED_IN", handedIn: handedIn(sitting) };
  };
  if (saved && handIn) {
    await markSittings(ctx.db, testId, [sittingId]);
    return done();
  }
  if (saved)
    return {
      state: "SAVED",
      now,
      endsAt: saved.endsAt,
      messages: live.messages,
    };

  const row = await ctx.db.submission.findUniqueOrThrow({
    where: { id: sittingId },
    select: { status: true, editTime: true },
  });
  if (row.status === "SUBMITTED") return done();
  if (!isOver(row.editTime, now)) return { state: "ELSEWHERE" };
  await closeAndMark(ctx.db, { testId });
  return done();
}
