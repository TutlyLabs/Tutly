import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSaver, type Saver, type SaveStatus } from "./saver";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

type Answer = { status: "SAVED" | "OUTDATED"; version: number } | Error;

function setUp(answers: Answer[]) {
  const sent: { code: string | undefined; basedOn: number | null }[] = [];
  const said: SaveStatus[] = [];
  const saver = createSaver({
    basedOn: null,
    onStatus: (status) => said.push(status),
    save: async ({ codes, basedOn }) => {
      sent.push({ code: codes.c, basedOn });
      await Promise.resolve();
      const answer = answers.shift() ?? {
        status: "SAVED" as const,
        version: sent.length,
      };
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
  const type = (code: string) =>
    saver.change({ language: "c", codes: { c: code } });
  return { saver, sent, said, type };
}

it("saves once after a pause, and only the last text", async () => {
  const { sent, said, type } = setUp([]);
  type("a");
  await vi.advanceTimersByTimeAsync(500);
  type("ab");
  await vi.advanceTimersByTimeAsync(5000);
  expect(sent).toEqual([{ code: "ab", basedOn: null }]);
  expect(said).toEqual(["saving", "saved"]);
});

it("leaves enough time between two saves, and says what it is based on", async () => {
  const { sent, type } = setUp([]);
  type("a");
  await vi.advanceTimersByTimeAsync(1300);
  type("b");
  await vi.advanceTimersByTimeAsync(1300);
  expect(sent).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1500);
  expect(sent[1]).toEqual({ code: "b", basedOn: 1 });
});

it("tries again by itself, with what was written since", async () => {
  const { sent, said, type } = setUp([new Error("offline")]);
  type("a");
  await vi.advanceTimersByTimeAsync(1500);
  expect(said.at(-1)).toBe("failed");
  type("ab");
  await vi.advanceTimersByTimeAsync(8000);
  expect(sent.at(-1)).toEqual({ code: "ab", basedOn: null });
  expect(said.at(-1)).toBe("saved");
});

it("stops for another tab until somebody has chosen", async () => {
  const { saver, sent, said, type } = setUp([
    { status: "OUTDATED", version: 7 },
  ]);
  type("mine");
  await vi.advanceTimersByTimeAsync(1500);
  expect(said.at(-1)).toBe("outdated");
  type("mine too");
  await vi.advanceTimersByTimeAsync(20_000);
  expect(sent).toHaveLength(1);

  saver.continueFrom(7, { language: "c", codes: { c: "mine too" } });
  await vi.advanceTimersByTimeAsync(3000);
  expect(sent[1]).toEqual({ code: "mine too", basedOn: 7 });
});

it("saves at once when the page is left", async () => {
  const { saver, sent, type } = setUp([]);
  type("a");
  await saver.flush();
  expect(sent).toHaveLength(1);
});

describe("waiting until everything has arrived", () => {
  const settle = async (saver: Saver, ms: number) => {
    let answer: boolean | undefined;
    void saver.settle().then((arrived) => (answer = arrived));
    await vi.advanceTimersByTimeAsync(ms);
    return answer;
  };

  it("does not come too soon after the last save", async () => {
    const { saver, sent, type } = setUp([]);
    type("a");
    await vi.advanceTimersByTimeAsync(1300);
    type("ab");
    expect(await settle(saver, 1000)).toBeUndefined();
    expect(sent).toHaveLength(1);
    expect(await settle(saver, 2000)).toBe(true);
    expect(sent.at(-1)).toEqual({ code: "ab", basedOn: 1 });
  });

  it("tries again, and says when it did not work", async () => {
    const { saver, type } = setUp([new Error("away")]);
    type("a");
    expect(await settle(saver, 1000)).toBe(true);

    const away = setUp(Array.from({ length: 50 }, () => new Error("away")));
    away.type("a");
    expect(await settle(away.saver, 12_000)).toBe(false);
  });

  it("does not go on once the time is over", async () => {
    const over = Object.assign(new Error("over"), {
      data: { code: "FORBIDDEN" },
    });
    const { saver, sent, said, type } = setUp([over]);
    type("a");
    expect(await settle(saver, 100)).toBe(false);
    type("ab");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sent).toHaveLength(1);
    expect(said).not.toContain("failed");
  });

  it("is quick when there is nothing to save", async () => {
    const { saver, sent } = setUp([]);
    expect(await settle(saver, 0)).toBe(true);
    expect(sent).toEqual([]);
  });
});
