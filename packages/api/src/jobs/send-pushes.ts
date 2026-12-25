import { z } from "zod";

import { sendDuePushes } from "../lib/notifications/deliver";
import { defineJob } from "./define";

export const sendPushes = defineJob({
  name: "notifications.push",
  input: z.object({}),
  run: async (_input, { db }) => ({ sent: await sendDuePushes(db) }),
});
