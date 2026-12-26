import { describe, expect, it, vi } from "vitest";

import { createPlayer } from "./player-store";

const withControls = (over = {}) => {
  const player = createPlayer();
  const controls = {
    play: vi.fn(),
    pause: vi.fn(),
    seek: vi.fn(),
    setMuted: vi.fn(),
    setCaptions: vi.fn(),
    ...over,
  };
  const detach = player.attach(controls);
  return { player, controls, detach };
};

describe("the player of a page", () => {
  it("never seeks outside the video", () => {
    const { player, controls } = withControls();
    player.set({ lengthSec: 100, positionSec: 95 });
    player.skip(10);
    expect(player.getState().positionSec).toBe(100);
    player.seek(-5);
    expect(controls.seek.mock.calls).toEqual([[100], [0]]);
  });

  it("goes to a chapter and plays, also after the end", () => {
    const { player, controls } = withControls();
    player.set({ lengthSec: 100, hasEnded: true });
    player.jumpTo(40);
    expect(controls.seek).toHaveBeenCalledWith(40);
    expect(controls.play).toHaveBeenCalledOnce();
    expect(player.getState()).toMatchObject({
      positionSec: 40,
      hasEnded: false,
    });
  });

  it("loads a player that reports nothing at the second", () => {
    const load = vi.fn();
    const { player, controls } = withControls({ load });
    player.jumpTo(400);
    expect(load).toHaveBeenCalledWith(400);
    expect(controls.seek).not.toHaveBeenCalled();
  });

  it("does nothing a source cannot do", () => {
    const player = createPlayer();
    player.jumpTo(5);
    player.toggle();
    player.toggleCaptions();
    expect(player.getState().positionSec).toBe(0);
    expect(player.can("seek")).toBe(false);
    const { player: other, controls } = withControls();
    other.toggleCaptions();
    expect(controls.setCaptions).not.toHaveBeenCalled();
  });

  it("tells listeners only about changes", () => {
    const { player } = withControls();
    const listener = vi.fn();
    const stop = player.subscribe(listener);
    player.set({ isPlaying: true });
    player.set({ isPlaying: true });
    expect(listener).toHaveBeenCalledOnce();
    stop();
    player.set({ isPlaying: false });
    expect(listener).toHaveBeenCalledOnce();
  });

  it("starts afresh for the next video, but keeps a newer one", () => {
    const { player, detach } = withControls();
    player.set({ positionSec: 50 });
    detach();
    expect(player.getState().positionSec).toBe(0);
    const detachOld = player.attach({ play: vi.fn() });
    player.attach({ pause: vi.fn() });
    detachOld();
    expect(player.can("pause")).toBe(true);
  });
});
