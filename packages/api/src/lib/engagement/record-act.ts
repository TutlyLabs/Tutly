import type { Db } from "@tutly/db";
import type { EngagementFeature } from "@tutly/utils/engagement";
import { createLogger } from "@tutly/logger";

import { handleAct } from "./handle-act";

const logger = createLogger("api:engagement");

/**
 * Something that may change what a student has earned. An act names the record,
 * never the reward: the handler reads the record again, so the same act may
 * arrive twice, late or out of order.
 */
export type Act =
  | { type: "submission.submitted"; submissionId: string }
  | { type: "submission.marked"; submissionId: string }
  | { type: "submission.removed"; assignmentId: string; username: string }
  /** Without `usernames`, the whole class. */
  | { type: "attendance.changed"; classId: string; usernames?: string[] }
  /** `playedSec` is the real playing time since the previous report. */
  | {
      type: "video.watched";
      userId: string;
      videoId: string;
      playedSec?: number;
    }
  | { type: "question.answered"; attemptId: string }
  | { type: "question.withdrawn"; questionId: string }
  | { type: "doubt.accepted"; doubtId: string }
  | { type: "contest.finished"; entryId: string }
  /**
   * May have come on, so check with `isFeatureOn`. Without a course or an
   * organisation, look wherever it is switched on.
   */
  | {
      type: "feature.switchedOn";
      feature: EngagementFeature;
      courseId: string | null;
      organizationId: string | null;
    };

/** `at` is when it happened, which decides the day even if handling is late. */
export type RecordedAct = Act & { at: Date };

/**
 * Call after the change is committed. Returns at once, and a failure is logged,
 * never thrown.
 */
export function recordAct(db: Db, act: Act): void {
  const recorded: RecordedAct = { ...act, at: new Date() };
  setImmediate(() => {
    Promise.resolve()
      .then(() => handleAct(db, recorded))
      .catch((err: unknown) => {
        logger.error({ err, act: act.type }, "engagement act failed");
      });
  });
}
