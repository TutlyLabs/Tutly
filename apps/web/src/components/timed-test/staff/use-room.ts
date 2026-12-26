import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/trpc/react";

import type { Room } from "./room";
import { mergeRoom } from "./room";

const EVERY_MS = 4_000;
/** Nobody looks at a page in the background. */
const HIDDEN_MS = 30_000;
const RETRY_MS = 8_000;

/** The room, a few seconds old at most. Only what has changed is sent. */
export function useRoom(testId: string) {
  const { client } = api.useUtils();
  const [room, setRoom] = useState<Room | null>(null);
  const [problem, setProblem] = useState<"gone" | "offline" | null>(null);
  const latest = useRef<Room | null>(null);
  /** Added to the clock of this device, it is the one of the server. */
  const offset = useRef(0);
  const again = useRef<() => void>(() => undefined);

  useEffect(() => {
    let isGone = false;
    let turn = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      clearTimeout(timer);
      const mine = ++turn;
      let wait = document.hidden ? HIDDEN_MS : EVERY_MS;
      try {
        const answer = await client.papers.room.query({
          testId,
          since: latest.current?.mark,
        });
        if (isGone || mine !== turn) return;
        offset.current = answer.now.getTime() - Date.now();
        latest.current = mergeRoom(latest.current, answer);
        if (latest.current) setRoom(latest.current);
        else wait = 0;
        setProblem(null);
      } catch (error) {
        if (isGone || mine !== turn) return;
        const code = (error as { data?: { code?: string } }).data?.code;
        setProblem(code === "NOT_FOUND" ? "gone" : "offline");
        if (code === "NOT_FOUND") return;
        wait = RETRY_MS;
      }
      timer = setTimeout(() => void look(), wait);
    };
    again.current = () => void look();
    const seen = () => !document.hidden && void look();
    document.addEventListener("visibilitychange", seen);
    void look();
    return () => {
      isGone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [client, testId]);

  const now = useCallback(() => Date.now() + offset.current, []);
  /** After something was done here. */
  const refresh = useCallback(() => again.current(), []);
  return { room, problem, now, refresh };
}
