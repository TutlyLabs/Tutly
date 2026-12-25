import type { Db } from "@tutly/db";
import type { DevicePlatform } from "@tutly/db/browser";

import type { PushMessage, PushOutcome, PushSender } from "./types";
import { createApnsSender } from "./apns";
import { createFcmSender } from "./fcm";

export type { PushMessage, PushOutcome } from "./types";

export type PushSenders = Record<DevicePlatform, PushSender | null>;

let configured: PushSenders | undefined;

export const getPushSenders = (): PushSenders =>
  (configured ??= { ANDROID: createFcmSender(), IOS: createApnsSender() });

/** Which kinds of phone this server has credentials for. */
export function getReachablePhones(
  senders: PushSenders = getPushSenders(),
): Record<DevicePlatform, boolean> {
  return { ANDROID: senders.ANDROID !== null, IOS: senders.IOS !== null };
}

export interface TestResult {
  platform: DevicePlatform;
  outcome: PushOutcome | "not-configured";
}

/** Sends to every phone of one person now and tells how each one went. */
export async function sendTestPush(
  db: Db,
  userId: string,
  message: PushMessage,
  senders: PushSenders = getPushSenders(),
): Promise<TestResult[]> {
  const devices = await db.deviceToken.findMany({
    where: { userId },
    select: { token: true, platform: true },
  });
  return Promise.all(
    devices.map(async ({ token, platform }) => {
      const [outcome = "not-configured" as const] =
        (await senders[platform]?.([{ token, message }])) ?? [];
      return { platform, outcome };
    }),
  );
}

export type UserOutcome = "sent" | "retry" | "no-device";

/** The best result over a user's phones; one that got it is enough. */
function combine(outcomes: readonly PushOutcome[]): UserOutcome {
  if (outcomes.includes("sent")) return "sent";
  return outcomes.includes("retry") ? "retry" : "no-device";
}

/** Sends one message per user to all of their phones. */
export async function sendToUsers(
  db: Db,
  messages: ReadonlyMap<string, PushMessage>,
  senders: PushSenders = getPushSenders(),
): Promise<Map<string, UserOutcome>> {
  const devices = await db.deviceToken.findMany({
    where: { userId: { in: [...messages.keys()] } },
    select: { userId: true, token: true, platform: true },
  });

  const results = new Map<string, PushOutcome[]>();
  const dead: string[] = [];
  for (const platform of ["ANDROID", "IOS"] as const) {
    const send = senders[platform];
    const own = devices.filter((device) => device.platform === platform);
    if (!send || own.length === 0) continue;
    const outcomes = await send(
      own.map(({ userId, token }) => ({
        token,
        message: messages.get(userId)!,
      })),
    );
    own.forEach(({ userId, token }, i) => {
      const outcome = outcomes[i] ?? "retry";
      if (outcome === "dead") dead.push(token);
      results.set(userId, [...(results.get(userId) ?? []), outcome]);
    });
  }

  if (dead.length > 0) {
    await db.deviceToken.deleteMany({ where: { token: { in: dead } } });
  }
  return new Map(
    [...messages.keys()].map((userId) => [
      userId,
      combine(results.get(userId) ?? []),
    ]),
  );
}
