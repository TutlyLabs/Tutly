import { describe, expect, it } from "vitest";

import type { WatchReport } from "./watch-tracker";
import { createWatchTracker } from "./watch-tracker";

function setup() {
  let now = 0;
  const sent: WatchReport[] = [];
  const tracker = createWatchTracker(() => now);
  const send = (report: WatchReport | null) => {
    if (report) sent.push(report);
  };
  let positionSec = 0;
  const update = (isPlaying: boolean) =>
    send(tracker.update({ positionSec, durationSec: 600.4, isPlaying }));
  const flush = () => send(tracker.flush());
  return {
    sent,
    flush,
    putBack: tracker.putBack,
    updateTo: (to: number) =>
      send(tracker.update({ positionSec: to, isPlaying: true })),
    wait: (seconds: number) => {
      now += seconds * 1000;
    },
    /** Plays with four updates a second, as browsers send them. */
    play: (seconds: number, speed = 1) => {
      update(true);
      for (let step = 0; step < seconds * 4; step += 1) {
        now += 250;
        positionSec += 0.25 * speed;
        update(true);
      }
    },
    pause: () => {
      update(false);
      flush();
    },
    seek: (to: number) => {
      positionSec = to;
      update(true);
    },
  };
}

describe("createWatchTracker", () => {
  it("reports once a minute, and what is left on pausing", () => {
    const { sent, play, pause } = setup();
    play(150);
    expect(sent).toHaveLength(2);
    pause();
    expect(sent).toHaveLength(3);
    expect(sent[0]).toEqual({
      positionSec: 60,
      durationSec: 600,
      playedSec: 60,
      seen: [[0, 60]],
    });
    expect(sent.flatMap((report) => report.seen)).toEqual([
      [0, 60],
      [60, 120],
      [120, 150],
    ]);
    expect(sent.reduce((sum, report) => sum + report.playedSec, 0)).toBe(150);
  });

  it("leaves out what was skipped", () => {
    const { sent, play, pause, seek } = setup();
    play(10);
    seek(300);
    play(10);
    seek(100);
    play(5);
    pause();
    expect(sent).toEqual([
      {
        positionSec: 105,
        durationSec: 600,
        playedSec: 25,
        seen: [
          [0, 10],
          [100, 105],
          [300, 310],
        ],
      },
    ]);
  });

  it("counts real time at double speed", () => {
    const { sent, play, pause } = setup();
    play(30, 2);
    pause();
    expect(sent).toMatchObject([{ playedSec: 30, seen: [[0, 60]] }]);
  });

  it("follows a tab in the background, whose timers are rare", () => {
    const { sent, updateTo, flush, wait } = setup();
    for (const positionSec of [0, 60, 120]) {
      updateTo(positionSec);
      wait(60);
    }
    flush();
    expect(sent.flatMap((report) => report.seen)).toEqual([
      [0, 60],
      [60, 120],
    ]);
  });

  it("does not count a pause as playing", () => {
    const { sent, play, pause, wait } = setup();
    play(10);
    pause();
    wait(600);
    play(10);
    pause();
    expect(sent.map((report) => report.playedSec)).toEqual([10, 10]);
  });

  it("stays silent when nothing changed", () => {
    const { sent, flush, pause, play } = setup();
    flush();
    pause();
    expect(sent).toEqual([]);
    play(5);
    pause();
    pause();
    flush();
    expect(sent).toHaveLength(1);
  });

  it("does not send the place back that it started from", () => {
    const tracker = createWatchTracker(() => 0);
    tracker.update({ positionSec: 0, isPlaying: false });
    tracker.update({ positionSec: 300, isPlaying: false });
    expect(tracker.flush()).toBeNull();
  });

  it("carries a report that did not arrive in the next one", () => {
    const { sent, flush, pause, play, putBack } = setup();
    play(20);
    pause();
    putBack(sent[0]!);
    play(5);
    pause();
    expect(sent[1]).toMatchObject({
      positionSec: 25,
      playedSec: 25,
      seen: [
        [0, 20],
        [20, 25],
      ],
    });
    putBack(sent[1]!);
    flush();
    expect(sent[2]).toEqual(sent[1]);
  });

  it("keeps the place when someone only jumps", () => {
    const { sent, seek, pause } = setup();
    seek(0);
    seek(400);
    pause();
    expect(sent).toMatchObject([{ positionSec: 400, playedSec: 0, seen: [] }]);
  });
});
