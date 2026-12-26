import type { JobDefinition } from "./define";
import { announceGroup } from "./announce-group";
import { countPastPoints } from "./count-past-points";
import { engagementDaily } from "./engagement-daily";
import { importUsers } from "./import-users";
import { notifyChatMessage } from "./notify-chat-message";
import { readMissingTestNames } from "./read-test-names";
import { refreshCodingScore } from "./refresh-coding-score";
import { removeFiles } from "./remove-deleted-files";
import { sendEmail } from "./send-email";
import { sendPushes } from "./send-pushes";
import { sweepNotifications } from "./sweep-notifications";

/** Every job a worker can run. Add new ones here, repeating ones included. */
export const jobs = [
  announceGroup,
  countPastPoints,
  engagementDaily,
  importUsers,
  notifyChatMessage,
  readMissingTestNames,
  refreshCodingScore,
  removeFiles,
  sendEmail,
  sendPushes,
  sweepNotifications,
] as unknown as readonly JobDefinition[];
