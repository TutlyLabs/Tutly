import { z } from "zod";

import { markUnmarked } from "../lib/papers/mark";
import { defineJob } from "./define";

/** Marks everybody who has handed in, after a test has ended for all. */
export const markTest = defineJob({
  name: "papers.mark",
  lane: "bulk",
  input: z.object({ testId: z.string() }),

  run: ({ testId }, { db }) => markUnmarked(db, { testId }),
});
