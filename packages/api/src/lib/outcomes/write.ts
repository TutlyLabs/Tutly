import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { OutcomeRules } from "@tutly/utils/papers";
import { numberOutcomes } from "@tutly/utils/papers";

import type {
  SaveOutcomes,
  SetOutcome,
  StoredOutcomes,
} from "../../schemas/outcomes";
import type { Transaction } from "../idempotency";
import { withLock } from "../idempotency";
import { askedInCourse, storedOutcomes } from "./questions";

/** Taps come quickly one after another, and must not undo each other. */
const change = (
  db: Db,
  courseId: string,
  next: (now: StoredOutcomes, tx: Transaction) => Promise<StoredOutcomes>,
) =>
  withLock(db, ["outcomes", courseId], async (tx) => {
    const outcomes = await next(await storedOutcomes(tx, courseId), tx);
    await tx.course.update({
      where: { id: courseId },
      data: { outcomes },
      select: { id: true },
    });
  });

export const saveOutcomes = (db: Db, { courseId, outcomes }: SaveOutcomes) =>
  change(db, courseId, async (now, tx) => {
    const asked = await askedInCourse(tx, courseId, now);
    const list = numberOutcomes(
      outcomes,
      now.list.map(({ number }) => number),
      asked.every(({ outcomes: own }) => own.length === 0),
    );
    const left = new Set(list.map(({ number }) => number));
    return {
      ...now,
      list,
      of: Object.fromEntries(
        Object.entries(now.of).filter(
          ([, number]) => number === null || left.has(number),
        ),
      ),
    };
  });

export const setOutcome = (
  db: Db,
  { courseId, questionId, outcome }: SetOutcome,
) =>
  change(db, courseId, async (now, tx) => {
    const isKnown =
      outcome === null || now.list.some(({ number }) => number === outcome);
    const asked = await askedInCourse(tx, courseId, now);
    if (!isKnown || asked.every(({ id }) => id !== questionId)) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Question not found" });
    }
    return { ...now, of: { ...now.of, [questionId]: outcome } };
  });

export const setRules = (db: Db, courseId: string, rules: OutcomeRules) =>
  change(db, courseId, (now) =>
    Promise.resolve({
      ...now,
      rules: { answer: rules.answer, levels: [...rules.levels] },
    }),
  );
