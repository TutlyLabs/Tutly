import { z } from "zod";

import { closeOverdue } from "../lib/papers/mark";
import { defineJob } from "./define";

/** Hands in for students whose time is over and who are no longer there. */
export const closeTests = defineJob({
  name: "papers.close",
  input: z.object({}),
  attempts: 1,
  repeat: { pattern: "* * * * *", timezone: "Asia/Kolkata" },

  run: (_, { db }) => closeOverdue(db),
});
