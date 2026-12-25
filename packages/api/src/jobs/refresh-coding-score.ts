import { z } from "zod";

import { fetchAndStoreScore } from "../lib/coding-platforms/stored-scores";
import { defineJob } from "./define";

export const refreshCodingScore = defineJob({
  name: "coding-scores.refresh",
  attempts: 2,
  backoffMs: 60_000,
  input: z.object({ platform: z.string(), handle: z.string() }),
  run: async ({ platform, handle }) => {
    await fetchAndStoreScore(platform, handle);
  },
});
