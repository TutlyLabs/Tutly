import { randomUUID } from "node:crypto";

import type { CodeResult, CodeRun, RunState } from "@tutly/utils/code-run";

import { logger } from "../logger.js";

/** After so many hand-ins in a row, somebody who only tries gets a turn. */
const HAND_INS_IN_A_ROW = 3;
const KEPT_MS = 10 * 60_000;

interface Try {
  id: string;
  owner: string;
  run: CodeRun;
  state: "WAITING" | "RUNNING" | "DONE";
  result?: CodeResult;
  /** Called when the state is final. */
  listeners: Set<() => void>;
}

interface Work {
  handIn: (_testRunId: string) => Promise<void>;
  run: (_run: CodeRun) => Promise<CodeResult>;
}

/**
 * Everything that runs code, one at a time. Hand-ins go first. "Run" is only in
 * memory: after a restart it is gone, and the page sends it again.
 */
export function createLane(work: Work) {
  const handIns: string[] = [];
  const tries: Try[] = [];
  const known = new Map<string, Try>();
  let current: string | null = null;
  let inARow = 0;
  let isStopped = false;

  const isHandInNext = (waiting: number, others: number, row: number) =>
    waiting > 0 && (others === 0 || row < HAND_INS_IN_A_ROW);

  /** How many come before the try at this place. */
  function ahead(place: number) {
    let [waiting, others, row, before] = [
      handIns.length,
      tries.length,
      inARow,
      current ? 1 : 0,
    ];
    for (let passed = 0; passed <= place; ) {
      if (isHandInNext(waiting, others, row)) {
        waiting -= 1;
        row += 1;
      } else {
        if (passed === place) break;
        passed += 1;
        others -= 1;
        row = 0;
      }
      before += 1;
    }
    return before;
  }

  function finish(item: Try, result: CodeResult) {
    item.state = "DONE";
    item.result = result;
    for (const listener of item.listeners) listener();
    item.listeners.clear();
    setTimeout(() => known.delete(item.id), KEPT_MS).unref();
  }

  async function go() {
    if (current || isStopped) return;
    if (isHandInNext(handIns.length, tries.length, inARow)) {
      current = handIns.shift()!;
      inARow += 1;
      await work.handIn(current).catch((err: unknown) => {
        logger.error({ err, testRunId: current }, "a hand-in could not be run");
      });
    } else {
      const item = tries.shift();
      if (!item) return;
      current = item.id;
      inARow = 0;
      item.state = "RUNNING";
      const result = await work.run(item.run).catch((err: unknown) => {
        logger.error({ err, language: item.run.language }, "code did not run");
        return { status: "RUNNER_ERROR" as const, results: [] };
      });
      finish(item, result);
    }
    current = null;
    void go();
  }

  const find = (id: string, owner: string) => {
    const item = known.get(id);
    return item?.owner === owner ? item : undefined;
  };

  function stateOf(item: Try): RunState {
    if (item.state === "DONE") return { state: "DONE", result: item.result! };
    if (item.state === "RUNNING") return { state: "RUNNING" };
    return { state: "WAITING", ahead: ahead(tries.indexOf(item)) };
  }

  return {
    addHandIn(testRunId: string) {
      if (current === testRunId || handIns.includes(testRunId)) return;
      handIns.push(testRunId);
      void go();
    },
    isTracked: (testRunId: string) =>
      current === testRunId || handIns.includes(testRunId),

    /** Whoever tries again does not need the one that still waits. */
    addTry(run: CodeRun, owner: string): string {
      const old = tries.findIndex((item) => item.owner === owner);
      if (old >= 0) {
        const [item] = tries.splice(old, 1);
        finish(item!, { status: "RUNNER_ERROR", results: [] });
        known.delete(item!.id);
      }
      const id = randomUUID();
      const item: Try = {
        id,
        owner,
        run,
        state: "WAITING",
        listeners: new Set(),
      };
      known.set(id, item);
      tries.push(item);
      void go();
      return id;
    },

    /** Answers when it is done, or after `waitMs` with how far it is. */
    async read(
      id: string,
      owner: string,
      waitMs = 0,
    ): Promise<RunState | null> {
      const item = find(id, owner);
      if (!item) return null;
      if (item.state !== "DONE" && waitMs > 0) {
        await new Promise<void>((resolve) => {
          const end = () => {
            clearTimeout(timer);
            item.listeners.delete(end);
            resolve();
          };
          const timer = setTimeout(end, waitMs);
          item.listeners.add(end);
        });
      }
      return find(id, owner) ? stateOf(item) : null;
    },

    snapshot: () => ({
      codeWaiting: handIns.length + tries.length,
      codeRunning: current ? 1 : 0,
    }),

    /** Starts nothing new and resolves when the last one is done. */
    async stop(pollMs = 100) {
      isStopped = true;
      while (current) await new Promise((r) => setTimeout(r, pollMs));
    },
  };
}
