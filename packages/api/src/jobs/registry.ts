import type { JobDefinition } from "./define";
import { announceGroup } from "./announce-group";
import { countPastPoints } from "./count-past-points";
import { engagementDaily } from "./engagement-daily";
import { forgetReportedMessages } from "./forget-reported-messages";
import { importUsers } from "./import-users";
import { notifyChatMessage } from "./notify-chat-message";
import { notifyCollegeNotice } from "./notify-college-notice";
import { readSkills } from "./read-skills";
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
  forgetReportedMessages,
  importUsers,
  notifyChatMessage,
  notifyCollegeNotice,
  readMissingTestNames,
  readSkills,
  refreshCodingScore,
  removeFiles,
  sendEmail,
  sendPushes,
  sweepNotifications,
] as unknown as readonly JobDefinition[];
