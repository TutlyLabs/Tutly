import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Channel } from "./channel";
import type { RedisClient } from "./client";
import { createChannel } from "./channel";
import { createRedisClient } from "./client";

const silent = { info: vi.fn(), warn: vi.fn() };
const channels: Channel[] = [];
const clients: RedisClient[] = [];

/** What one process has. */
function process_(name: string, url: string | undefined) {
  const redis = createRedisClient({ url, logger: silent });
  const channel = createChannel(name, { url, redis, logger: silent });
  clients.push(redis);
  channels.push(channel);
  const heard: (string | null)[] = [];
  const stop = channel.listen((message) => heard.push(message));
  return { channel, heard, stop };
}

afterEach(async () => {
  await Promise.all(channels.splice(0).map((channel) => channel.close()));
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

describe("a channel without Redis", () => {
  it("still reaches its own process", async () => {
    const one = process_("test", undefined);
    await one.channel.tell("room a");
    one.stop();
    await one.channel.tell("room b");
    expect(one.heard).toEqual(["room a"]);
  });
});

const liveUrl = process.env.TEST_REDIS_URL;

describe.skipIf(!liveUrl && !process.env.CI)("a channel over Redis", () => {
  it("reaches every process once", async () => {
    const name = `test:${randomUUID()}`;
    const one = process_(name, liveUrl);
    const two = process_(name, liveUrl);
    // Until both listen.
    await vi.waitFor(
      async () => {
        await one.channel.tell("ready");
        await two.channel.tell("ready");
        expect(two.heard.filter((word) => word === "ready").length).toBe(
          one.heard.filter((word) => word === "ready").length,
        );
        expect(one.heard.length).toBeGreaterThan(2);
      },
      { timeout: 10_000, interval: 50 },
    );
    await one.channel.tell("room a b\nc");
    await vi.waitFor(() => expect(two.heard).toContain("room a b\nc"));
    const count = (heard: (string | null)[]) =>
      heard.filter((word) => word === "room a b\nc").length;
    expect([count(one.heard), count(two.heard)]).toEqual([1, 1]);
  });
});
