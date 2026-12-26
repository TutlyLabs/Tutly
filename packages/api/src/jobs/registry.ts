import type { JobDefinition } from "./define";
import { announceGroup } from "./announce-group";
import { closeTests } from "./close-tests";
import { countPastPoints } from "./count-past-points";
import { deleteTestRecords } from "./delete-test-records";
import { engagementDaily } from "./engagement-daily";
import { importUsers } from "./import-users";
import { markTest } from "./mark-test";
import { notifyChatMessage } from "./notify-chat-message";
import { readSkills } from "./read-skills";
import { readMissingTestNames } from "./read-test-names";
import { refreshCodingScore } from "./refresh-coding-score";
import { removeFiles } from "./remove-deleted-files";
import { runExerciseAgain } from "./run-exercise-again";
import { sendEmail } from "./send-email";
import { sendPushes } from "./send-pushes";
import { sweepNotifications } from "./sweep-notifications";
import { tellLate } from "./tell-late";
import { tellMarks } from "./tell-marks";
import { tellTest } from "./tell-test";
import { writeToStudents } from "./write-to-students";

/** Every job a worker can run. Add new ones here, repeating ones included. */
export const jobs = [
  announceGroup,
  closeTests,
  countPastPoints,
  deleteTestRecords,
  engagementDaily,
  importUsers,
  markTest,
  notifyChatMessage,
  readMissingTestNames,
  readSkills,
  refreshCodingScore,
  removeFiles,
  runExerciseAgain,
  sendEmail,
  sendPushes,
  sweepNotifications,
  tellLate,
  tellTest,
  tellMarks,
  writeToStudents,
] as unknown as readonly JobDefinition[];
