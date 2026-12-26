import { z } from "zod";

import { closeAndMark } from "../lib/papers/mark";
import { defineJob } from "./define";

/** Hands in for students whose time is over and who are no longer there. */
export const closeTests = defineJob({
  name: "papers.close",
  input: z.object({}),
  attempts: 1,
  repeat: { pattern: "* * * * *", timezone: "Asia/Kolkata" },

  run: (_, { db }) => closeAndMark(db),
});
