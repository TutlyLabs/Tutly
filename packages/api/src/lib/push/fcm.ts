import type { Message } from "firebase-admin/messaging";

import { createLogger } from "@tutly/logger";

import type { PushOutcome, PushSender } from "./types";

const logger = createLogger("api:push");

const APP_NAME = "tutly-fcm";
const MAX_BATCH = 500;

const DEAD = [
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
];
const TEMPORARY = [
  "messaging/internal-error",
  "messaging/server-unavailable",
  "messaging/message-rate-exceeded",
  "messaging/device-message-rate-exceeded",
  "app/network-error",
  "app/network-timeout",
];

export function outcomeOf(code: string | undefined): PushOutcome {
  if (!code) return "retry";
  if (DEAD.includes(code)) return "dead";
  return TEMPORARY.includes(code) ? "retry" : "failed";
}

/** Null without `FIREBASE_SERVICE_ACCOUNT_JSON`. */
export function createFcmSender(env = process.env): PushSender | null {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  let account: Record<string, string>;
  try {
    account = JSON.parse(raw) as Record<string, string>;
  } catch {
    logger.error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON");
    return null;
  }

  const getMessaging = async () => {
    const { cert, getApps, initializeApp } = await import("firebase-admin/app");
    const messaging = await import("firebase-admin/messaging");
    const app =
      getApps().find((a) => a.name === APP_NAME) ??
      initializeApp({ credential: cert(account) }, APP_NAME);
    return messaging.getMessaging(app);
  };

  return async (targets) => {
    const outcomes: PushOutcome[] = [];
    for (let i = 0; i < targets.length; i += MAX_BATCH) {
      const batch = targets.slice(i, i + MAX_BATCH);
      const messages = batch.map(
        ({ token, message }): Message => ({
          token,
          notification: { title: message.title, body: message.body },
          data: { url: message.url },
          android: {
            priority: "high",
            collapseKey: message.collapseId,
            notification: { tag: message.collapseId },
          },
        }),
      );
      try {
        const messaging = await getMessaging();
        const { responses } = await messaging.sendEach(messages);
        for (const { success, error } of responses) {
          const outcome = success ? "sent" : outcomeOf(error?.code);
          if (outcome === "failed") {
            logger.warn({ code: error?.code }, "fcm refused a message");
          }
          outcomes.push(outcome);
        }
      } catch (err) {
        logger.error({ err, count: batch.length }, "fcm batch failed");
        outcomes.push(...batch.map(() => "retry" as const));
      }
    }
    return outcomes;
  };
}
