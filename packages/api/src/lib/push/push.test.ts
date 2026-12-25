import { generateKeyPairSync, verify } from "node:crypto";
import { createServer } from "node:http2";
import type { Http2Server, ServerHttp2Stream } from "node:http2";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import type { PushMessage, PushOutcome, PushSender } from "./types";
import { sendToUsers } from ".";
import { createApnsSender, createJwt, readApnsConfig } from "./apns";
import { createFcmSender, outcomeOf } from "./fcm";

const message: PushMessage = {
  title: "New class",
  body: "Loops in Python",
  url: "/courses/class?id=1",
  collapseId: "push-1",
};

const { privateKey, publicKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const config = {
  key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  keyId: "KEY1",
  teamId: "TEAM1",
  bundleId: "app.example",
  origin: "",
};

let server: Http2Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
});

describe("Apple sender", () => {
  it("signs a token that Apple's public key check accepts", () => {
    const [header, body, signature] = createJwt(config, 1_000_000).split(".");
    expect(JSON.parse(Buffer.from(header!, "base64url").toString())).toEqual({
      alg: "ES256",
      kid: "KEY1",
    });
    expect(JSON.parse(Buffer.from(body!, "base64url").toString())).toEqual({
      iss: "TEAM1",
      iat: 1_000,
    });
    expect(
      verify(
        "sha256",
        Buffer.from(`${header}.${body}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature!, "base64url"),
      ),
    ).toBe(true);
  });

  it("sends each message and tells dead phones from temporary problems", async () => {
    const seen: Array<Record<string, unknown>> = [];
    server = createServer();
    server.on("stream", (stream: ServerHttp2Stream, headers) => {
      let body = "";
      stream.on("data", (chunk) => (body += String(chunk)));
      stream.on("end", () => {
        const path = String(headers[":path"]);
        seen.push({ path, topic: headers["apns-topic"], ...JSON.parse(body) });
        const token = path.split("/").pop();
        const [status, reason] =
          token === "gone"
            ? [410, "Unregistered"]
            : token === "bad"
              ? [400, "BadDeviceToken"]
              : token === "busy"
                ? [503, "ServiceUnavailable"]
                : token === "wrong"
                  ? [403, "InvalidProviderToken"]
                  : [200, null];
        stream.respond({ ":status": status as number });
        stream.end(reason ? JSON.stringify({ reason }) : "");
      });
    });
    await new Promise<void>((resolve) => server!.listen(0, resolve));
    const { port } = server.address() as AddressInfo;

    const send = createApnsSender({
      ...config,
      origin: `http://127.0.0.1:${port}`,
    })!;
    const tokens = ["ok", "gone", "bad", "busy", "wrong"];
    expect(await send(tokens.map((token) => ({ token, message })))).toEqual([
      "sent",
      "dead",
      "dead",
      "retry",
      "failed",
    ]);
    expect(seen[0]).toMatchObject({
      path: "/3/device/ok",
      topic: "app.example",
      aps: { alert: { title: "New class", body: "Loops in Python" } },
      url: "/courses/class?id=1",
    });
  });

  it("asks for a retry when Apple cannot be reached", async () => {
    const send = createApnsSender({ ...config, origin: "http://127.0.0.1:9" })!;
    expect(await send([{ token: "a", message }])).toEqual(["retry"]);
  });

  it("is off until every variable is set", () => {
    const partial = { APNS_KEY: "x", APNS_KEY_ID: "y" };
    expect(readApnsConfig(partial as unknown as NodeJS.ProcessEnv)).toBeNull();
  });
});

describe("Android sender", () => {
  it("forgets a phone only when the service says it is gone", () => {
    expect(outcomeOf("messaging/registration-token-not-registered")).toBe(
      "dead",
    );
    // Also returned for a bad message, so it must not cost anyone their token.
    expect(outcomeOf("messaging/invalid-argument")).toBe("failed");
    expect(outcomeOf("messaging/server-unavailable")).toBe("retry");
  });

  it("is off without credentials or with broken ones", () => {
    const env = (value?: string) =>
      ({
        FIREBASE_SERVICE_ACCOUNT_JSON: value,
      }) as unknown as NodeJS.ProcessEnv;
    expect(createFcmSender(env())).toBeNull();
    expect(createFcmSender(env("{not json"))).toBeNull();
  });
});

describe("sendToUsers", () => {
  const devices = [
    { userId: "ann", token: "ann-old", platform: "ANDROID" },
    { userId: "ann", token: "ann-new", platform: "ANDROID" },
    { userId: "bob", token: "bob-ios", platform: "IOS" },
    { userId: "cat", token: "cat-old", platform: "ANDROID" },
  ];
  const makeDb = () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 0 });
    const findMany = vi.fn().mockResolvedValue(devices);
    const db = { deviceToken: { findMany, deleteMany } } as unknown as Db;
    return { db, deleteMany };
  };
  const sender =
    (outcomes: Record<string, PushOutcome>): PushSender =>
    (targets) =>
      Promise.resolve(targets.map(({ token }) => outcomes[token] ?? "sent"));

  it("reaches every phone and removes dead tokens", async () => {
    const { db, deleteMany } = makeDb();
    const results = await sendToUsers(
      db,
      new Map(["ann", "bob", "cat", "dan"].map((id) => [id, message])),
      {
        ANDROID: sender({ "ann-old": "dead", "cat-old": "dead" }),
        IOS: sender({ "bob-ios": "retry" }),
      },
    );
    expect(Object.fromEntries(results)).toEqual({
      ann: "sent",
      bob: "retry",
      cat: "no-device",
      dan: "no-device",
    });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ["ann-old", "cat-old"] } },
    });
  });

  it("does nothing without credentials", async () => {
    const { db } = makeDb();
    const results = await sendToUsers(db, new Map([["ann", message]]), {
      ANDROID: null,
      IOS: null,
    });
    expect(results.get("ann")).toBe("no-device");
  });
});
