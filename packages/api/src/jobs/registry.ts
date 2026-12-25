import type { JobDefinition } from "./define";
import { importUsers } from "./import-users";
import { notifyChatMessage } from "./notify-chat-message";
import { refreshCodingScore } from "./refresh-coding-score";
import { sendEmail } from "./send-email";

/** Every job a worker can run. Add new ones here, repeating ones included. */
export const jobs = [
  importUsers,
  notifyChatMessage,
  refreshCodingScore,
  sendEmail,
] as unknown as readonly JobDefinition[];
