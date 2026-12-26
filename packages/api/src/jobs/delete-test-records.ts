import { z } from "zod";

import { deleteOldRecords } from "../lib/papers/forget";
import { defineJob } from "./define";

/** What was noticed during tests is only kept for a while. */
export const deleteTestRecords = defineJob({
  name: "papers.delete-records",
  lane: "bulk",
  attempts: 3,
  input: z.object({}),
  repeat: { pattern: "40 2 * * *", timezone: "Asia/Kolkata" },

  run: (_, { db }) => deleteOldRecords(db),
});
