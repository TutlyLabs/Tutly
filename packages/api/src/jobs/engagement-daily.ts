import { z } from "zod";

import { runDaily } from "../lib/engagement/daily";
import { defineJob } from "./define";

/** After midnight, when a finished week can be closed. */
export const engagementDaily = defineJob({
  name: "engagement.daily",
  lane: "bulk",
  attempts: 3,
  backoffMs: 5 * 60_000,
  input: z.object({}),
  repeat: { pattern: "20 0 * * *", timezone: "Asia/Kolkata" },

  run: (_, { db }) => runDaily(db),
});
