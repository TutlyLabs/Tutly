import type { Db } from "@tutly/db";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { Earned } from "./awards";
import type { RecordedAct } from "./record-act";
import { startCountingPast } from "../../jobs/count-past-points";
import { settleAssignment, settleClass } from "./awards";
import { settleComeback } from "./comeback";
import { settleOpenClass, settleSavedWork } from "./study";

/** Turns an act into points and active days. */
export async function handleAct(db: Db, act: RecordedAct): Promise<void> {
  await settleAct(db, act, new Date());
}

async function settleAct(
  db: Db,
  act: RecordedAct,
  now: Date,
): Promise<Earned[]> {
  const day = dayKeyOf(act.at);
  switch (act.type) {
    case "submission.submitted":
    case "submission.marked": {
      const submission = await db.submission.findUnique({
        where: { id: act.submissionId },
        select: {
          attachmentId: true,
          enrolledUser: { select: { username: true, courseId: true } },
        },
      });
      if (!submission) return [];
      const { username, courseId } = submission.enrolledUser;
      const earned = await settleAssignment(db, submission.attachmentId, now, [
        username,
      ]);
      if (act.type === "submission.marked") return earned;
      const bonus = { username, courseId, day, now };
      return [...earned, ...(await settleComeback(db, bonus))];
    }

    case "submission.removed": {
      const { assignmentId, username } = act;
      const earned = await settleAssignment(db, assignmentId, now, [username]);
      const assignment = await db.attachment.findUnique({
        where: { id: assignmentId },
        select: { courseId: true, class: { select: { courseId: true } } },
      });
      const courseId = assignment?.courseId ?? assignment?.class?.courseId;
      const bonus = { username, courseId: courseId ?? null, day, now };
      return [...earned, ...(await settleComeback(db, bonus))];
    }

    case "attendance.changed":
      return settleClass(db, act.classId, now, act.usernames);

    // Pays once the server measures what was played.
    case "video.watched":
      return [];

    case "work.saved":
      return settleSavedWork(db, act, now);

    case "class.open":
      return settleOpenClass(db, act, now);

    case "feature.switchedOn":
      // Everything else reads what points store.
      if (act.feature === "engagement.points")
        await startCountingPast({
          startedAt: act.at.toISOString(),
          scope: { courseId: act.courseId, organizationId: act.organizationId },
          after: null,
        });
      return [];
  }
}
