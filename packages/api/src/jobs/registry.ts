import type { JobDefinition } from "./define";
import { countPastPoints } from "./count-past-points";
import { engagementDaily } from "./engagement-daily";
import { importUsers } from "./import-users";
import { notifyChatMessage } from "./notify-chat-message";
import { readMissingTestNames } from "./read-test-names";
import { refreshCodingScore } from "./refresh-coding-score";
import { sendEmail } from "./send-email";

/** Every job a worker can run. Add new ones here, repeating ones included. */
export const jobs = [
  countPastPoints,
  engagementDaily,
  importUsers,
  notifyChatMessage,
  readMissingTestNames,
  refreshCodingScore,
  sendEmail,
] as unknown as readonly JobDefinition[];
