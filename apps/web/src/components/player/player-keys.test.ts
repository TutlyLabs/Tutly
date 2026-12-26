import { describe, expect, it, vi } from "vitest";

import { createPlayer } from "./player-store";
import { handlePlayerKey } from "./use-player-keys";

const CHAPTERS = [
  { at: 0, title: "A" },
  { at: 60, title: "B" },
];

/** An element inside of what the selector names. */
const inside = (name: string) => ({
  closest: (selector: string) =>
    selector.split(", ").includes(name) ? {} : null,
});

function press(key: string, target: object = {}, init = {}) {
  const player = createPlayer();
  const controls = {
    play: vi.fn(),
    pause: vi.fn(),
    seek: vi.fn(),
    setMuted: vi.fn(),
  };
  player.attach(controls);
  player.set({ positionSec: 30, lengthSec: 100 });
  const onFull = vi.fn();
  const preventDefault = vi.fn();
  const event = { key, target, preventDefault, ...init };
  handlePlayerKey(event as never, player, CHAPTERS, onFull);
  return { ...controls, onFull, isTaken: preventDefault.mock.calls.length > 0 };
}

describe("keys of the player", () => {
  it("play, skip, go to the next chapter, and fill the screen", () => {
    expect(press(" ").play).toHaveBeenCalledOnce();
    expect(press("k").play).toHaveBeenCalledOnce();
    expect(press("ArrowLeft").seek).toHaveBeenCalledWith(20);
    expect(press("ArrowRight").seek).toHaveBeenCalledWith(40);
    expect(press("C").seek).toHaveBeenCalledWith(60);
    expect(press("m").setMuted).toHaveBeenCalledWith(true);
    expect(press("f").onFull).toHaveBeenCalledOnce();
  });

  it("are left alone while somebody types", () => {
    const editor = { isContentEditable: true };
    for (const field of [inside("textarea"), inside("input"), editor])
      for (const key of [" ", "k", "c", "f", "ArrowLeft"])
        expect(press(key, field).isTaken).toBe(false);
  });

  it("leave Space to a focused button, and shortcuts to the browser", () => {
    const button = inside("button");
    expect(press(" ", button).isTaken).toBe(false);
    expect(press("k", button).play).toHaveBeenCalledOnce();
    expect(press("f", {}, { ctrlKey: true }).isTaken).toBe(false);
    expect(press("x").isTaken).toBe(false);
  });
});
