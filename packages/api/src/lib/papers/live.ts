import type { Db } from "@tutly/db";

import { readPaper } from "../../schemas/papers";

/** What every save needs to know about the test, without reading it each time. */
export interface LiveTest {
  messages: { at: string; text: string }[];
  watchesLeaving: boolean;
  ignoreLeaving: ReadonlySet<string>;
}

const KEEP_MS = 3_000;
const cache = new Map<string, { at: number; live: Promise<LiveTest> }>();

async function read(db: Db, testId: string): Promise<LiveTest> {
  const row = await db.attachment.findUnique({
    where: { id: testId },
    select: { paper: true },
  });
  const { messages, watch, needs } = readPaper(row?.paper);
  return {
    messages,
    watchesLeaving: watch.leaving,
    ignoreLeaving: new Set(
      Object.entries(needs).flatMap(([username, need]) =>
        need.ignoreLeaving ? [username] : [],
      ),
    ),
  };
}

export function liveTest(db: Db, testId: string): Promise<LiveTest> {
  const now = Date.now();
  const known = cache.get(testId);
  if (known && now - known.at < KEEP_MS) return known.live;
  for (const [id, { at }] of cache) if (now - at >= KEEP_MS) cache.delete(id);
  const live = read(db, testId);
  cache.set(testId, { at: now, live });
  live.catch(() => cache.delete(testId));
  return live;
}

/** After a change by a teacher, so that this process shows it at once. */
export const forgetLiveTest = (testId: string) => cache.delete(testId);
