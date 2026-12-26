import type { Db } from "@tutly/db";
import type { Channel } from "@tutly/redis";
import { createLogger } from "@tutly/logger";
import { createChannel } from "@tutly/redis";

import { HERE_MS } from "./people";

const logger = createLogger("api:rooms");

/** One statement for everybody who is connected to this process. */
const SIGN_MS = 60_000;
/** Proxies close a connection on which nothing is said. */
const PING_MS = 25_000;
const LOOK_MS = 1_000;
/** Pages of one person, on all their devices that reach this server. */
const MOST_PAGES = 5;
/** After that a page asks again, with a session that is checked again. */
const LONGEST_MS = 15 * 60_000;

/** What to ask for again. A message changes nothing else. */
export type News = "room" | "chat";
const wordsOf = (news: string) => `event: ${news}\ndata:\n\n`;

export interface Sitter {
  roomId: string;
  userId: string;
}

/** An open page. */
interface Line extends Sitter {
  since: number;
  heardAt: number;
  send: (words: string) => void;
  close: () => void;
}

/**
 * Keeps the open pages of all rooms in this process. It only says that
 * something changed; what a person may see is asked for as usual.
 */
export class LiveRooms {
  private readonly lines = new Set<Line>();
  private readonly timers: ReturnType<typeof setInterval>[] = [];
  private stopListening: (() => void) | null = null;

  constructor(
    private readonly db: Db,
    private readonly channel: Channel,
    private readonly isStopping: () => boolean = () => false,
  ) {}

  tell(roomId: string, news: News = "room"): Promise<void> {
    return this.channel.tell(`${news} ${roomId}`);
  }

  /** `send` gets the text of an event stream. Returns how to hang up. */
  open(
    { roomId, userId }: Sitter,
    { send, close }: Pick<Line, "send" | "close">,
  ): () => void {
    const now = Date.now();
    const line = { roomId, userId, send, close, since: now, heardAt: now };
    // In the order they were opened.
    const own = [...this.lines].filter((one) => one.userId === userId);
    for (const old of own.slice(0, Math.max(0, own.length + 1 - MOST_PAGES)))
      old.close();
    this.lines.add(line);
    if (this.lines.size === 1) this.begin();
    send(wordsOf("room"));
    return () => this.hangUp(line);
  }

  /** A page that asks now goes to another server. */
  get isClosing() {
    return this.isStopping();
  }

  get size() {
    return this.lines.size;
  }

  private hangUp(line: Line) {
    if (!this.lines.delete(line)) return;
    if (this.lines.size === 0) this.end();
    // The others hear about it once the seat counts as empty.
    setTimeout(() => {
      if (!this.sits(line)) void this.tell(line.roomId);
    }, HERE_MS + LOOK_MS).unref();
  }

  private sits({ roomId, userId }: Sitter) {
    return [...this.lines].some(
      (line) => line.roomId === roomId && line.userId === userId,
    );
  }

  private begin() {
    this.stopListening = this.channel.listen((message) => {
      const [news = "room", roomId] = message?.split(" ") ?? [];
      // Some news may be lost, so everybody asks for everything.
      for (const line of [...this.lines])
        if (message === null || line.roomId === roomId)
          this.say(line, wordsOf(news));
    });
    this.timers.push(
      setInterval(() => void this.sign(), SIGN_MS),
      setInterval(() => this.look(), LOOK_MS),
    );
    for (const timer of this.timers) timer.unref();
  }

  private end() {
    this.stopListening?.();
    this.stopListening = null;
    for (const timer of this.timers.splice(0)) clearInterval(timer);
  }

  private say(line: Line, words: string) {
    line.heardAt = Date.now();
    try {
      line.send(words);
    } catch {
      this.hangUp(line);
    }
  }

  private look() {
    const now = Date.now();
    const isStopping = this.isStopping();
    for (const line of [...this.lines]) {
      if (isStopping || now - line.since > LONGEST_MS) line.close();
      else if (now - line.heardAt > PING_MS) this.say(line, ":\n\n");
    }
  }

  /** Whoever got up stays up, so only seats that are taken are renewed. */
  private async sign() {
    const lines = [...this.lines];
    const rooms = lines.map(({ roomId }) => roomId);
    const users = lines.map(({ userId }) => userId);
    try {
      await this.db.$executeRaw`
        update "GroupMember" m set "hereAt" = ${new Date()}
        from unnest(${rooms}::text[], ${users}::text[]) as s(room, person)
        where m."groupId" = s.room and m."userId" = s.person
          and m."hereAt" is not null`;
    } catch (err) {
      logger.warn({ err }, "seats were not renewed");
    }
  }
}

const shared = globalThis as unknown as {
  tutlyLiveRooms?: LiveRooms;
} & Record<symbol, { draining: boolean } | undefined>;

/** The one of this process, for every bundle that imports it. */
export const liveRooms = (db: Db): LiveRooms =>
  (shared.tutlyLiveRooms ??= new LiveRooms(
    db,
    createChannel("tutly:rooms"),
    // A server that stops waits for open requests, and these never end.
    () => shared[Symbol.for("tutly.lifecycle")]?.draining ?? false,
  ));

/** Where somebody sits hears that their own timer changed. */
export async function tellOwnRoom(db: Db, userId: string): Promise<void> {
  const seat = await db.groupMember.findFirst({
    where: { userId, hereAt: { not: null }, group: { type: "ROOM" } },
    select: { groupId: true },
  });
  if (seat) await liveRooms(db).tell(seat.groupId);
}
