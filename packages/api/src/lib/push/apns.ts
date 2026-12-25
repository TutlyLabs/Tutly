import { createPrivateKey, sign } from "node:crypto";
import { connect } from "node:http2";
import type { ClientHttp2Session } from "node:http2";

import { createLogger } from "@tutly/logger";

import type { PushOutcome, PushSender, PushTarget } from "./types";

const logger = createLogger("api:push");

const REQUEST_TIMEOUT_MS = 10_000;
const PARALLEL = 100;
/** Apple refuses tokens older than an hour and too frequent new ones. */
const JWT_LIFETIME_MS = 45 * 60_000;
const KEEP_FOR_SECONDS = 24 * 60 * 60;

export interface ApnsConfig {
  /** Contents of the .p8 key file. */
  key: string;
  keyId: string;
  teamId: string;
  bundleId: string;
  origin: string;
}

/** Null unless all of the `APNS_*` variables are set. */
export function readApnsConfig(env = process.env): ApnsConfig | null {
  const { APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID } = env;
  if (!APNS_KEY || !APNS_KEY_ID || !APNS_TEAM_ID || !APNS_BUNDLE_ID) {
    return null;
  }
  return {
    key: APNS_KEY.replace(/\\n/g, "\n"),
    keyId: APNS_KEY_ID,
    teamId: APNS_TEAM_ID,
    bundleId: APNS_BUNDLE_ID,
    origin:
      env.APNS_ENVIRONMENT === "development"
        ? "https://api.sandbox.push.apple.com"
        : "https://api.push.apple.com",
  };
}

const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

export function createJwt(config: ApnsConfig, now: number): string {
  const content = [
    encode({ alg: "ES256", kid: config.keyId }),
    encode({ iss: config.teamId, iat: Math.floor(now / 1_000) }),
  ].join(".");
  const signature = sign("sha256", Buffer.from(content), {
    key: createPrivateKey(config.key),
    dsaEncoding: "ieee-p1363",
  });
  return `${content}.${signature.toString("base64url")}`;
}

function outcomeOf(status: number, reason: string | undefined): PushOutcome {
  if (status === 200) return "sent";
  if (
    status === 410 ||
    reason === "BadDeviceToken" ||
    reason === "Unregistered"
  ) {
    return "dead";
  }
  return status === 429 || status >= 500 ? "retry" : "failed";
}

function sendOne(
  session: ClientHttp2Session,
  config: ApnsConfig,
  jwt: string,
  { token, message }: PushTarget,
): Promise<PushOutcome> {
  return new Promise((resolve) => {
    const request = session.request({
      ":method": "POST",
      ":path": `/3/device/${encodeURIComponent(token)}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": config.bundleId,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-collapse-id": message.collapseId.slice(0, 64),
      "apns-expiration": String(
        Math.floor(Date.now() / 1_000) + KEEP_FOR_SECONDS,
      ),
    });
    let status = 0;
    let body = "";
    request.setEncoding("utf8");
    request.on("response", (headers) => {
      status = Number(headers[":status"]);
    });
    request.on("data", (chunk: string) => (body += chunk));
    request.on("end", () => {
      let reason: string | undefined;
      try {
        reason = (JSON.parse(body) as { reason?: string }).reason;
      } catch {
        // A successful answer has no body.
      }
      const outcome = status === 0 ? "retry" : outcomeOf(status, reason);
      if (outcome === "failed") {
        logger.warn({ status, reason }, "apns refused a message");
      }
      resolve(outcome);
    });
    request.on("error", () => resolve("retry"));
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.close();
      resolve("retry");
    });
    request.end(
      JSON.stringify({
        aps: {
          alert: { title: message.title, body: message.body },
          sound: "default",
        },
        url: message.url,
      }),
    );
  });
}

/**
 * Sends straight to Apple. The iOS app registers Apple's own device tokens,
 * which the Android service cannot deliver to.
 */
export function createApnsSender(
  config: ApnsConfig | null = readApnsConfig(),
): PushSender | null {
  if (!config) return null;
  let jwt = "";
  let jwtCreatedAt = 0;

  return async (targets) => {
    if (targets.length === 0) return [];
    if (Date.now() - jwtCreatedAt > JWT_LIFETIME_MS) {
      try {
        jwt = createJwt(config, Date.now());
        jwtCreatedAt = Date.now();
      } catch (err) {
        logger.error({ err }, "APNS_KEY is not a valid key");
        return targets.map(() => "failed" as const);
      }
    }

    const session = connect(config.origin);
    session.on("error", (err) => logger.error({ err }, "apns unreachable"));
    try {
      const outcomes: PushOutcome[] = [];
      for (let i = 0; i < targets.length; i += PARALLEL) {
        const batch = targets.slice(i, i + PARALLEL);
        outcomes.push(
          ...(await Promise.all(
            batch.map((target) =>
              session.destroyed
                ? ("retry" as const)
                : sendOne(session, config, jwt, target),
            ),
          )),
        );
      }
      return outcomes;
    } finally {
      session.close();
    }
  };
}
