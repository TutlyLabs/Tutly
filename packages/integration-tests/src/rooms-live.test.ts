import * as liveRoute from "@/app/api/rooms/live/route";
import pg from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveRooms } from "@tutly/api/lib/rooms/live";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createOrganization,
  createUser,
  setPassword,
} from "./harness/factories";
import { as, Browser } from "./harness/session";

const EVENING = new Date("2026-12-16T19:00:00+05:30");
const MINUTE = 60_000;
const PASSWORD = "correct-horse-battery";
const original = pg.Client.prototype.query;

let ana: TestUser;
let kab: TestUser;
let ananya: Api;
let kabir: Api;
let roomId: string;

beforeEach(async () => {
  const organization = await createOrganization();
  [ana, kab] = await Promise.all([
    createUser(organization),
    createUser(organization),
  ]);
  await db.profile.createMany({
    data: [ana, kab].map(({ id }) => ({
      userId: id,
      dateOfBirth: new Date("2005-01-10"),
    })),
  });
  [ananya, kabir] = await Promise.all([as(ana), as(kab)]);
  ({ id: roomId } = await ananya.rooms.make({
    name: "Night shift",
    purpose: "",
    startsAt: null,
  }));
  const page = await ananya.rooms.get({ roomId });
  await kabir.rooms.take({ key: page.isClosed ? "" : page.link!.key });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Several servers that hear each other, as over Redis. */
function servers(count: number) {
  const listeners = new Set<(message: string | null) => void>();
  const state = { isStopping: false };
  const all = Array.from(
    { length: count },
    () =>
      new LiveRooms(
        db,
        {
          tell: (message) => {
            for (const listener of [...listeners]) listener(message);
            return Promise.resolve();
          },
          listen: (listener) => {
            listeners.add(listener);
            return () => void listeners.delete(listener);
          },
          close: () => Promise.resolve(),
        },
        () => state.isStopping,
      ),
  );
  return { all, listeners, state };
}

function page(live: LiveRooms, { id }: TestUser, room = roomId) {
  const words: string[] = [];
  let isClosed = false;
  const hangUp = live.open(
    { roomId: room, userId: id },
    {
      send: (one) => words.push(one),
      close: () => {
        isClosed = true;
        hangUp();
      },
    },
  );
  const news = () => words.filter((one) => one.startsWith("event:")).length - 1;
  return { hangUp, words, news, isClosed: () => isClosed };
}

describe("an open page of a room", () => {
  it("hears of changes on every server, and only of its own room", async () => {
    const { all, listeners } = servers(2);
    const [first, second] = all as [LiveRooms, LiveRooms];
    const [one, two, other] = [
      page(first, ana),
      page(second, kab),
      page(second, kab, "another-room"),
    ];
    await second.tell(roomId);
    expect([one.news(), two.news(), other.news()]).toEqual([1, 1, 0]);
    // After a lost connection nobody knows what was missed.
    for (const listener of listeners) listener(null);
    expect([one.news(), two.news(), other.news()]).toEqual([2, 2, 1]);
    for (const { hangUp } of [one, two, other]) hangUp();
    expect(listeners.size).toBe(0);
  });

  it("keeps the seat with one statement a minute, and not of who got up", async () => {
    await ananya.rooms.sit({ roomId });
    await kabir.rooms.sit({ roomId });
    await kabir.rooms.getUp({ roomId });
    const seatOf = async ({ id }: TestUser) =>
      (
        await db.groupMember.findUniqueOrThrow({
          where: { groupId_userId: { groupId: roomId, userId: id } },
        })
      ).hereAt;
    vi.useFakeTimers({
      toFake: ["Date", "setInterval", "clearInterval", "setTimeout"],
      now: EVENING,
    });
    const write = vi.spyOn(db, "$executeRaw");
    const { all } = servers(1);
    const pages = [page(all[0]!, ana), page(all[0]!, kab)];
    vi.advanceTimersByTime(MINUTE);
    expect(write).toHaveBeenCalledTimes(1);
    await write.mock.results[0]!.value;
    write.mockRestore();
    expect(await seatOf(ana)).toEqual(new Date(EVENING.getTime() + MINUTE));
    expect(await seatOf(kab)).toBeNull();
    // Something is said before a proxy gives up on it.
    expect(pages[0]!.words.filter((one) => one === ":\n\n")).toHaveLength(2);

    // The others hear once the seat counts as empty.
    pages[1]!.hangUp();
    const before = pages[0]!.news();
    vi.advanceTimersByTime(2 * MINUTE);
    expect(pages[0]!.news()).toBe(before);
    vi.advanceTimersByTime(MINUTE);
    expect(pages[0]!.news()).toBe(before + 1);
    pages[0]!.hangUp();
  });

  it("is one of five at most for each person", () => {
    const { all } = servers(1);
    const own = Array.from({ length: 6 }, () => page(all[0]!, ana));
    const other = page(all[0]!, kab);
    expect(own.map((one) => one.isClosed())).toEqual([
      true,
      ...Array.from({ length: 5 }, () => false),
    ]);
    expect(other.isClosed()).toBe(false);
    for (const { hangUp } of [...own, other]) hangUp();
  });

  it("is closed when its server stops, and after a while", () => {
    vi.useFakeTimers({
      toFake: ["Date", "setInterval", "clearInterval", "setTimeout"],
      now: EVENING,
    });
    const { all, state } = servers(1);
    const long = page(all[0]!, ana);
    vi.advanceTimersByTime(15 * MINUTE);
    expect(long.isClosed()).toBe(false);
    vi.advanceTimersByTime(MINUTE);
    expect(long.isClosed()).toBe(true);
    const open = page(all[0]!, ana);
    state.isStopping = true;
    vi.advanceTimersByTime(1_000);
    expect(open.isClosed()).toBe(true);
    expect(all[0]!.size).toBe(0);
  });
});

describe("the route of an open page", () => {
  const path = (id: string) => `/api/rooms/live?room=${id}`;

  it("takes a seat and brings what changes, only for its people", async () => {
    await Promise.all([ana, kab].map((one) => setPassword(one, PASSWORD)));
    const browser = new Browser();
    expect((await browser.call(liveRoute, path(roomId))).status).toBe(401);
    await browser.signIn(kab.username, PASSWORD);
    expect((await browser.call(liveRoute, path("no-room"))).status).toBe(404);

    const response = await browser.call(liveRoute, path(roomId));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("cache-control")).toContain("no-transform");
    const reader = response.body!.getReader();
    const read = async () =>
      new TextDecoder().decode((await reader.read()).value);
    expect(await read()).toContain("event: room");
    expect(await ananya.rooms.get({ roomId })).toMatchObject({
      people: [{ seat: "AWAY" }, { id: kab.id, seat: "HERE" }],
    });
    const arrives = read();
    await ananya.rooms.sit({ roomId });
    expect(await arrives).toContain("event: room");
    const next = read();
    await ananya.rooms.start({ roomId, minutes: 25, rest: 5 });
    expect(await next).toContain("event: room");

    // An own timer that starts is a change for the others too.
    const again = read();
    const now = new Date();
    const set = {
      title: "Assignment 8",
      forId: "todo",
      roomId,
      startedAt: now,
      endsAt: new Date(now.getTime() + 25 * MINUTE),
      lengthSec: 25 * 60,
      restSec: 300,
    };
    const at = Object.fromEntries(
      Object.keys(set).map((name) => [name, now.getTime()]),
    );
    await kabir.planner.sync({
      cursor: null,
      sentAt: now.getTime(),
      sessions: [{ id: "session-1", at, set }],
    });
    expect(await again).toContain("event: room");
    expect(await ananya.rooms.get({ roomId })).toMatchObject({
      people: [{}, { seat: "FOCUS", doing: "Assignment 8" }],
    });
    // Connecting again is no news, and a message is only news for the chat.
    const last = read();
    await kabir.rooms.sit({ roomId });
    await ananya.rooms.end({ roomId });
    expect(await last).toContain("event: room");
    const said = read();
    await kabir.rooms.sit({ roomId });
    await ananya.rooms.say({ roomId, text: "Break" });
    expect(await said).toContain("event: chat");
    await reader.cancel();
  });
});

describe("a full room", () => {
  /** What the pages of eight people ask for in an hour with two rounds. */
  it("costs little", async () => {
    const people = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const user = await createUser(
          await db.organization.findUniqueOrThrow({
            where: { id: ana.organizationId! },
          }),
        );
        await db.profile.create({
          data: { userId: user.id, dateOfBirth: new Date("2005-01-10") },
        });
        return as(user, { isUnlimited: true });
      }),
    );
    const own = await ananya.rooms.get({ roomId });
    const key = own.isClosed ? "" : own.link!.key;
    for (const api of people) await api.rooms.take({ key });
    const everybody = [
      await as(ana, { isUnlimited: true }),
      await as(kab, { isUnlimited: true }),
      ...people,
    ];

    const counted = { reads: 0, writes: 0 };
    const query = vi
      .spyOn(pg.Client.prototype, "query")
      .mockImplementation(function (this: pg.Client, ...given: unknown[]) {
        const [first] = given as [string | { text?: string }];
        const text = typeof first === "string" ? first : (first.text ?? "");
        if (/^\s*(insert|update|delete)/i.test(text)) counted.writes += 1;
        else if (/^\s*(select|with)/i.test(text)) counted.reads += 1;
        return (original as (...all: unknown[]) => unknown).apply(this, given);
      } as never);
    const cost = async (act: () => Promise<unknown>) => {
      Object.assign(counted, { reads: 0, writes: 0 });
      await act();
      return { ...counted };
    };
    const [host] = everybody as [Api];
    for (const api of everybody) await api.rooms.sit({ roomId });
    const again = await cost(() => host.rooms.sit({ roomId }));
    const look = await cost(() => host.rooms.get({ roomId }));
    const chat = await cost(() => host.rooms.messages({ roomId }));
    const say = await cost(() => host.rooms.say({ roomId, text: "Tea" }));
    query.mockRestore();
    expect(look.writes + chat.writes).toBe(0);
    expect(look.reads).toBeLessThanOrEqual(8);
    expect(chat.reads).toBeLessThanOrEqual(6);
    expect(again.writes).toBe(1);
    expect(say.writes).toBe(1);
  });
});
