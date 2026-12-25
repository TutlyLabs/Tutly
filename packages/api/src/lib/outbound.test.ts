import { createServer } from "node:http";
import type { RequestListener, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { OutboundOptions } from "./outbound";
import { createOutboundFetch, ServiceUnavailableError } from "./outbound";

let server: Server | undefined;

async function serve(listener: RequestListener) {
  const requests = vi.fn(listener);
  server = createServer(requests);
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, requests };
}

const client = (options: Partial<OutboundOptions> = {}) =>
  createOutboundFetch({ service: "Example", timeoutMs: 2_000, ...options });

afterEach(async () => {
  vi.useRealTimers();
  server?.closeAllConnections();
  await new Promise((resolve) =>
    server ? server.close(resolve) : resolve(null),
  );
  server = undefined;
});

const advance = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe("deadline", () => {
  it("gives up on a service that never answers", async () => {
    const { url } = await serve(() => undefined);
    const call = client({ timeoutMs: 50 })(url);
    await expect(call).rejects.toThrow(ServiceUnavailableError);
    await expect(call).rejects.toThrow(
      "Example is not responding. Please try again later.",
    );
  });

  it("covers a body that stalls half way", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { url } = await serve((_req, res) => void res.write("partial"));
    const response = await client({ timeoutMs: 80 })(url);
    vi.advanceTimersByTime(80);
    await expect(response.text()).rejects.toThrow();
  });

  it("lets a streamed body outlive the deadline when asked to", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let finish = () => {};
    const { url } = await serve((_req, res) => {
      res.write("first ");
      finish = () => res.end("second");
    });
    const response = await client({ timeoutMs: 60, untilHeaders: true })(url);
    vi.advanceTimersByTime(1_000);
    finish();
    expect(await response.text()).toBe("first second");
  });

  it("passes a caller's own cancellation through and does not count it", async () => {
    let caller = new AbortController();
    const { url, requests } = await serve(() => caller.abort());
    const call = client({ failureLimit: 1 });
    await expect(
      call(url, { signal: caller.signal }),
    ).rejects.not.toBeInstanceOf(ServiceUnavailableError);
    caller = new AbortController();
    await expect(call(url, { signal: caller.signal })).rejects.toThrow();
    expect(requests).toHaveBeenCalledTimes(2);
  });
});

describe("circuit breaker", () => {
  it("stops calling after repeated failures, then checks with one call", async () => {
    let status = 503;
    const { url, requests } = await serve((_req, res) => {
      res.statusCode = status;
      res.end();
    });
    vi.useFakeTimers({ toFake: ["Date"] });
    const call = client({ failureLimit: 3, cooldownMs: 30_000 });

    for (let i = 0; i < 3; i++) expect((await call(url)).status).toBe(503);
    await expect(call(url)).rejects.toThrow(ServiceUnavailableError);
    expect(requests).toHaveBeenCalledTimes(3);

    status = 200;
    advance(30_001);
    const outcomes = await Promise.allSettled([call(url), call(url)]);
    expect(outcomes.map((o) => o.status)).toEqual(["fulfilled", "rejected"]);
    expect(requests).toHaveBeenCalledTimes(4);

    expect((await call(url)).status).toBe(200);
  });

  it("stays closed when the check fails", async () => {
    const { url, requests } = await serve((_req, res) => {
      res.statusCode = 500;
      res.end();
    });
    vi.useFakeTimers({ toFake: ["Date"] });
    const call = client({ failureLimit: 2, cooldownMs: 1_000 });
    await call(url);
    await call(url);

    advance(1_001);
    expect((await call(url)).status).toBe(500);
    await expect(call(url)).rejects.toThrow(ServiceUnavailableError);
    expect(requests).toHaveBeenCalledTimes(3);
  });

  it("does not count answers that are the caller's fault", async () => {
    const { url } = await serve((_req, res) => {
      res.statusCode = 404;
      res.end();
    });
    const call = client({ failureLimit: 1 });
    for (let i = 0; i < 3; i++) expect((await call(url)).status).toBe(404);
  });

  it("keeps services apart", async () => {
    const { url } = await serve((_req, res) => {
      res.statusCode = 500;
      res.end();
    });
    const broken = client({ failureLimit: 1 });
    await broken(url);
    await expect(broken(url)).rejects.toThrow(ServiceUnavailableError);
    expect((await client({ failureLimit: 1 })(url)).status).toBe(500);
  });
});
