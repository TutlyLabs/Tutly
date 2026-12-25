import { describe, expect, it } from "@jest/globals";
import supertest from "supertest";

import { createServer } from "../server";

describe("server", () => {
  it("status check returns 200", async () => {
    await supertest(createServer())
      .get("/status")
      .expect(200)
      .then((res) => {
        expect(res.body.ok).toBe(true);
      });
  });

  it("message endpoint says hello", async () => {
    await supertest(createServer())
      .get("/message/jared")
      .expect(200)
      .then((res) => {
        expect(res.body.message).toBe("hello jared");
      });
  });

  it("separates liveness from readiness while draining", async () => {
    let draining = false;
    const app = createServer(() => draining);
    await supertest(app).get("/health/ready").expect(200);
    draining = true;
    await supertest(app).get("/health/ready").expect(503);
    await supertest(app).get("/health/live").expect(200);
  });

  it("returns a request id, and replaces a malformed one", async () => {
    const app = createServer();
    const kept = await supertest(app)
      .get("/status")
      .set("x-request-id", "edge-id-123");
    expect(kept.headers["x-request-id"]).toBe("edge-id-123");
    const replaced = await supertest(app)
      .get("/status")
      .set("x-request-id", "not valid");
    expect(replaced.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});
