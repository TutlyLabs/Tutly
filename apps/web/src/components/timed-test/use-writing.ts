"use client";

import { useEffect, useRef, useState } from "react";

import { api } from "@/trpc/react";

import { deviceKeeper, newSeat } from "./on-device";
import type { OpenPaper, TestServer, TestSession, TestState } from "./session";
import { createSession } from "./session";

/** Longer than any good answer takes, and short enough to notice a dead line. */
const PATIENCE_MS = 15_000;

function signalFor(ms: number) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  return { signal: stop.signal, done: () => clearTimeout(timer) };
}

async function withPatience<T>(work: (signal: AbortSignal) => Promise<T>) {
  const { signal, done } = signalFor(PATIENCE_MS);
  try {
    return await work(signal);
  } finally {
    done();
  }
}

/** The calls of one open page. A new page gets a new seat. */
export function useTestServer(testId: string, userId: string) {
  const { client } = api.useUtils();
  const [seat] = useState(newSeat);
  const [keeper] = useState(() => deviceKeeper(testId, userId));
  return {
    keeper,
    enter: () =>
      withPatience((signal) =>
        client.papers.enter.mutate({ testId, seat }, { signal }),
      ),
    serverFor: (sittingId: string): TestServer => ({
      save: (input) =>
        withPatience((signal) =>
          client.papers.save.mutate(
            { sittingId, tab: seat.tab, ...input },
            { signal },
          ),
        ),
      handIn: (input) =>
        withPatience((signal) =>
          client.papers.handIn.mutate(
            { sittingId, tab: seat.tab, ...input },
            { signal },
          ),
        ),
      sendLate: (input) =>
        withPatience((signal) =>
          client.papers.sendLate.mutate({ sittingId, ...input }, { signal }),
        ),
    }),
  };
}

type Server = ReturnType<typeof useTestServer>;

/** The session of an open test, and its state for the page. */
export function useWriting(paper: OpenPaper, { keeper, serverFor }: Server) {
  const [state, setState] = useState<TestState | null>(null);
  const session = useRef<TestSession | null>(null);
  const makeServer = useRef(serverFor);

  useEffect(() => {
    const made = createSession({
      paper,
      server: makeServer.current(paper.sittingId),
      keeper,
      onChange: setState,
    });
    session.current = made;
    const wake = () => {
      if (document.visibilityState === "visible") made.wake();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
      made.leave();
    };
  }, [paper, keeper]);

  const hasUnsent = (state?.unsent ?? 0) > 0;
  useEffect(() => {
    if (!hasUnsent) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [hasUnsent]);

  return { state, session };
}

/** The time left by the clock of the server, new every second. */
export function useTimeLeft(
  session: { readonly current: TestSession | null },
  endsAt: number,
) {
  const [left, setLeft] = useState(Number.POSITIVE_INFINITY);
  useEffect(() => {
    const look = () =>
      setLeft(Math.max(0, endsAt - (session.current?.now() ?? Date.now())));
    look();
    const timer = setInterval(look, 1_000);
    return () => clearInterval(timer);
  }, [session, endsAt]);
  return left;
}
