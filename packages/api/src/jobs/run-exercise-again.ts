import { z } from "zod";

import { runSomeAgain } from "../lib/exercises/recheck";
import { defineJob } from "./define";
import { enqueueAndForget } from "./enqueue";

interface Outcome {
  isDone: boolean;
}

const NEXT_LOOK_MS = 5_000;

/** Sends all hand-ins of an exercise to the runner again, a few at a time. */
export const runExerciseAgain = defineJob({
  name: "exercises.run-again",
  input: z.object({
    exerciseId: z.string(),
    startedAt: z.iso.datetime(),
    look: z.number().int().default(1),
  }),

  async run({ exerciseId, startedAt, look }, { db }): Promise<Outcome> {
    const { isDone } = await runSomeAgain(db, exerciseId, new Date(startedAt));
    if (!isDone) {
      await enqueueAndForget(
        runExerciseAgain,
        { exerciseId, startedAt, look: look + 1 },
        {
          delayMs: NEXT_LOOK_MS,
          key: JSON.stringify([exerciseId, startedAt, look + 1]),
        },
      );
    }
    return { isDone };
  },
});
