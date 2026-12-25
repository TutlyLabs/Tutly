import { z } from "zod";

import type { JobDefinition } from "./define";
import { afterEarning } from "../lib/engagement/after-earning";
import { runBackfill } from "../lib/engagement/backfill";
import { defineJob } from "./define";
import { enqueueAndForget } from "./enqueue";

/** Short, because imports wait for the same worker. */
const STEP_MS = 5_000;

const inputSchema = z.object({
  /** When points were switched on; switching on again starts again. */
  startedAt: z.string(),
  scope: z.object({
    courseId: z.string().nullable(),
    organizationId: z.string().nullable(),
  }),
  after: z
    .object({ courseId: z.string(), position: z.string().nullable() })
    .nullable(),
});
type Input = z.infer<typeof inputSchema>;

/** The same step is queued once, however often points are switched on. */
export const startCountingPast = (input: Input) =>
  enqueueAndForget(countPastPoints, input, { key: JSON.stringify(input) });

/** What students earned before points were switched on. */
export const countPastPoints: JobDefinition<Input, void> = defineJob({
  name: "engagement.count-past",
  lane: "bulk",
  input: inputSchema,

  async run({ startedAt, scope, after }, { db }) {
    const next = await runBackfill(db, {
      scope,
      after,
      budgetMs: STEP_MS,
      onEarned: (earned, now) => afterEarning(db, earned, now),
    });
    if (next) await startCountingPast({ startedAt, scope, after: next });
  },
});
