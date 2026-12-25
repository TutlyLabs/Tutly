import { describe, expect, it } from "@jest/globals";
import type { DestinationStream } from "pino";

import {
  createRootLogger,
  isSensitiveKey,
  REDACT_CENSOR,
  requestIdHeaders,
  resolveLevel,
  resolveRequestId,
  runWithRequestContext,
} from "..";

interface Capture {
  stream: DestinationStream;
  records: Record<string, unknown>[];
}

function capture(): Capture {
  const records: Record<string, unknown>[] = [];
  return {
    records,
    stream: {
      write(chunk: string) {
        records.push(JSON.parse(chunk) as Record<string, unknown>);
      },
    },
  };
}

describe("resolveLevel", () => {
  it("defaults to info", () => {
    expect(resolveLevel({} as NodeJS.ProcessEnv)).toBe("info");
  });

  it("is silent under NODE_ENV=test", () => {
    expect(resolveLevel({ NODE_ENV: "test" } as NodeJS.ProcessEnv)).toBe("silent");
  });

  it("honours LOG_LEVEL over the test default", () => {
    expect(resolveLevel({ NODE_ENV: "test", LOG_LEVEL: "DEBUG" } as NodeJS.ProcessEnv)).toBe(
      "debug",
    );
  });

  it("ignores an unknown LOG_LEVEL", () => {
    expect(resolveLevel({ LOG_LEVEL: "loud" } as NodeJS.ProcessEnv)).toBe("info");
  });
});

describe("level filtering", () => {
  it("drops records below the configured level", () => {
    const { stream, records } = capture();
    const logger = createRootLogger({ level: "warn" }, stream);

    logger.info("ignored");
    logger.debug("ignored");
    logger.warn("kept");

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ msg: "kept" });
  });

  it("emits nothing when silent", () => {
    const { stream, records } = capture();
    createRootLogger({ level: "silent" }, stream).error("nope");
    expect(records).toHaveLength(0);
  });
});

describe("redaction", () => {
  const logger = () => {
    const { stream, records } = capture();
    return { log: createRootLogger({ level: "trace" }, stream), records };
  };

  it("censors sensitive keys at the top level", () => {
    const { log, records } = logger();
    log.info({ password: "hunter2", email: "user@example.com", keep: "visible" }, "signup");

    expect(records[0]).toMatchObject({
      password: REDACT_CENSOR,
      email: REDACT_CENSOR,
      keep: "visible",
    });
  });

  it("censors nested and doubly-nested sensitive keys", () => {
    const { log, records } = logger();
    log.info(
      {
        user: { email: "user@example.com", password: "hunter2", id: "u_1" },
        payload: { account: { newPassword: "x", phoneNumber: "+10000000000", name: "ok" } },
      },
      "update",
    );

    expect(records[0]).toMatchObject({
      user: { email: REDACT_CENSOR, password: REDACT_CENSOR, id: "u_1" },
      payload: { account: { newPassword: REDACT_CENSOR, phoneNumber: REDACT_CENSOR, name: "ok" } },
    });
  });

  it("censors auth headers including hyphenated keys", () => {
    const { log, records } = logger();
    log.info(
      {
        req: { headers: { authorization: "Bearer secret", "user-agent": "jest" } },
        res: { headers: { "set-cookie": "session=abc" } },
      },
      "request",
    );

    expect(records[0]).toMatchObject({
      req: { headers: { authorization: REDACT_CENSOR, "user-agent": "jest" } },
      res: { headers: { "set-cookie": REDACT_CENSOR } },
    });
  });

  it("censors tokens on child logger bindings", () => {
    const { log, records } = logger();
    log.child({ name: "api:auth" }).error({ accessToken: "at", refreshToken: "rt" }, "refresh");

    expect(records[0]).toMatchObject({
      name: "api:auth",
      accessToken: REDACT_CENSOR,
      refreshToken: REDACT_CENSOR,
    });
  });

  it("censors at any depth, inside arrays and in binding objects", () => {
    const { log, records } = logger();
    log
      .child({ job: { workerSecret: "abc" } })
      .info({ a: { b: { c: [{ d: { newPassword: "x", id: 1 } }] } } }, "deep");

    expect(records[0]).toMatchObject({
      job: { workerSecret: REDACT_CENSOR },
      a: { b: { c: [{ d: { newPassword: REDACT_CENSOR, id: 1 } }] } },
    });
  });

  it("never logs request bodies or procedure input", () => {
    const { log, records } = logger();
    log.info({ body: { answer: "my essay" }, input: { q: "x" }, rawInput: "y" }, "request");

    expect(records[0]).toMatchObject({
      body: REDACT_CENSOR,
      input: REDACT_CENSOR,
      rawInput: REDACT_CENSOR,
    });
  });

  it.each([
    ["an email in the message", "sent to someone@example.com"],
    ["a url-encoded email", "GET /u?q=someone%40example.com"],
    ["a bearer token", "Authorization: Bearer abcdefghijklmnop"],
    ["database credentials", "connect postgresql://app:hunter2secret@db:5432/x failed"],
    ["a signed url", "GET https://s3/x?X-Amz-Signature=deadbeefcafe&a=1"],
    ["a jwt", "bad token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln"],
    ["an api key", "key tutly_sk_abc123 rejected"],
  ])("scrubs %s", (_name, message) => {
    const { log, records } = logger();
    log.info({ note: message }, message);

    const line = JSON.stringify(records[0]);
    expect(line).toContain(REDACT_CENSOR);
    expect(line).not.toMatch(
      /someone|abcdefghijklmnop|hunter2secret|deadbeef|eyJhbGci|tutly_sk_abc/,
    );
  });

  it("leaves ordinary fields and package versions readable", () => {
    const { log, records } = logger();
    const kept = {
      emailVerified: true,
      tokenCount: 3,
      frame: "node_modules/@tutly/db/next@16.5.0_react@19.3.1/index.js",
      url: "http://localhost:3010/enqueue",
      cachedInputs: 2,
    };
    log.info(kept, "ok");
    expect(records[0]).toMatchObject(kept);
  });

  it("survives circular, binary and oversized values", () => {
    const { log, records } = logger();
    const loop: Record<string, unknown> = { id: 1 };
    loop.self = loop;
    log.info({ loop, file: Buffer.from("x"), text: "a".repeat(50_000), n: 10n }, "odd");

    expect(records[0]).toMatchObject({
      loop: { id: 1, self: "[Circular]" },
      file: "[Binary]",
      n: "10",
    });
    expect((records[0]!.text as string).length).toBeLessThan(5_000);
  });

  it("stays fast on long hostile strings", () => {
    const { log } = logger();
    const start = performance.now();
    for (let i = 0; i < 20; i++) log.info({ text: "a@".repeat(50_000) }, "%40".repeat(5_000));
    expect(performance.now() - start).toBeLessThan(2_000);
  });

  it("classifies keys regardless of case and separators", () => {
    for (const key of ["API_KEY", "set-cookie", "x-worker-secret", "userEmail", "csrf_token"]) {
      expect(isSensitiveKey(key)).toBe(true);
    }
    for (const key of ["path", "userId", "organizationId", "hashtag", "tokens_used"]) {
      expect(isSensitiveKey(key)).toBe(false);
    }
  });
});

describe("error serialisation", () => {
  it("serialises err without leaking redacted fields", () => {
    const { stream, records } = capture();
    createRootLogger({ level: "info" }, stream).error(
      { err: new Error("boom"), userId: "u_1" },
      "failed",
    );

    expect(records[0]).toMatchObject({ msg: "failed", userId: "u_1" });
    expect((records[0] as { err: { message: string } }).err.message).toBe("boom");
  });

  it("drops request config and bodies attached to http client errors", () => {
    const { stream, records } = capture();
    const err = Object.assign(new Error("Request failed with status code 500"), {
      code: "ERR_BAD_RESPONSE",
      config: { headers: { Authorization: "token abc" }, data: '{"answer":"my essay"}' },
      response: { data: { name: "A Student" } },
    });
    createRootLogger({ level: "info" }, stream).error({ err }, "failed");

    const logged = records[0]!.err as Record<string, unknown>;
    expect(Object.keys(logged).sort()).toEqual(["code", "message", "stack", "type"]);
    expect(logged.type).toBe("Error");
    expect(JSON.stringify(records[0])).not.toMatch(/essay|A Student|token abc/);
  });

  it("strips query arguments from prisma errors, with or without a message", () => {
    const { stream, records } = capture();
    const err = new Error(
      '\nInvalid `db.user.create()` invocation:\n\n{\n  data: {\n    name: "A Student",\n  }\n}\n\nArgument `username` is missing.',
    );
    err.name = "PrismaClientValidationError";
    const log = createRootLogger({ level: "info" }, stream);
    log.error({ err }, "create failed");
    log.error(err);
    log.error({ err });

    expect(records).toHaveLength(3);
    for (const record of records) {
      expect(JSON.stringify(record)).not.toContain("A Student");
      expect((record.err as { message: string }).message).toBe(
        "Invalid `db.user.create()` invocation: Argument `username` is missing.",
      );
    }
  });

  it("keeps the cause chain", () => {
    const { stream, records } = capture();
    const err = new Error("outer", { cause: new Error("inner someone@example.com") });
    createRootLogger({ level: "info" }, stream).error({ err }, "failed");

    const { cause } = records[0]!.err as { cause: { message: string } };
    expect(cause.message).toBe(`inner ${REDACT_CENSOR}`);
  });
});

describe("request context", () => {
  it("adds ids to every line inside the scope, across awaits", async () => {
    const { stream, records } = capture();
    const log = createRootLogger({ level: "info" }, stream);

    await runWithRequestContext({ requestId: "req-12345678" }, async () => {
      await Promise.resolve();
      runWithRequestContext({ userId: "u_1", organizationId: "o_1" }, () => log.info("inner"));
      log.info("outer");
    });
    log.info("outside");

    expect(records[0]).toMatchObject({
      requestId: "req-12345678",
      userId: "u_1",
      organizationId: "o_1",
    });
    expect(records[1]).toMatchObject({ requestId: "req-12345678" });
    expect(records[1]).not.toHaveProperty("userId");
    expect(records[2]).not.toHaveProperty("requestId");
  });

  it("does not mix concurrent requests", async () => {
    const { stream, records } = capture();
    const log = createRootLogger({ level: "info" }, stream);
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        runWithRequestContext({ requestId: `request-${i}` }, async () => {
          await new Promise((resolve) => setTimeout(resolve, i % 3));
          log.info({ expected: `request-${i}` }, "done");
        }),
      ),
    );
    expect(records).toHaveLength(20);
    for (const record of records) expect(record.requestId).toBe(record.expected);
  });

  it("forwards the id only when there is one", () => {
    expect(requestIdHeaders()).toEqual({});
    runWithRequestContext({ requestId: "req-12345678" }, () => {
      expect(requestIdHeaders()).toEqual({ "x-request-id": "req-12345678" });
    });
  });

  it("replaces a malformed inbound id", () => {
    expect(resolveRequestId("abc-12345678")).toBe("abc-12345678");
    for (const bad of [null, undefined, "", "short", "a b c d e f g h", 'x"}\n{"level":"info', "a".repeat(65)]) {
      expect(resolveRequestId(bad)).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});
