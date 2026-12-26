import type { Db } from "@tutly/db";
import { dayKeyOf } from "@tutly/utils/engagement";

import { withStudents } from "../engagement/ledger";

/** An open page reports about once a minute. */
const MAX_REPORT_MS = 120_000;
/** The last report of a session comes a little late, and clocks differ. */
const LATE_MS = 60_000;

/**
 * A page of Tutly is in view while the timer runs. The server measures the time
 * between two reports, so one that comes twice or late adds nothing.
 */
export function proveFocus(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<void> {
  return withStudents(db, [userId], async (tx) => {
    const running = await tx.focusSession.findFirst({
      where: {
        userId,
        deletedAt: null,
        closedAt: null,
        pausedAt: null,
        startedAt: { lte: new Date(now.getTime() + LATE_MS) },
        endsAt: { gte: new Date(now.getTime() - LATE_MS) },
      },
      select: { id: true },
    });
    if (!running) return;
    const where = { userId_day: { userId, day: dayKeyOf(now) } };
    const stored = await tx.studyDay.findUnique({ where });
    const passed = stored?.lastFocusAt
      ? now.getTime() - stored.lastFocusAt.getTime()
      : 0;
    // After a longer gap the page was not in view in between.
    const added =
      passed > 0 && passed <= MAX_REPORT_MS ? Math.floor(passed / 1000) : 0;
    await tx.studyDay.upsert({
      where,
      create: { ...where.userId_day, lastFocusAt: now },
      update: { focusSec: { increment: added }, lastFocusAt: now },
    });
  });
}
