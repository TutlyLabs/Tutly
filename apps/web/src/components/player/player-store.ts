export interface PlayerState {
  /** The player can be used. */
  isReady: boolean;
  isPlaying: boolean;
  /** Waiting for the network while it should play. */
  isWaiting: boolean;
  hasStarted: boolean;
  hasEnded: boolean;
  positionSec: number;
  /** 0 until the player knows. */
  lengthSec: number;
  speed: number;
  /** 0 to 1. */
  volume: number;
  isMuted: boolean;
  /** `null` when there are none, or when the player cannot switch them. */
  captionsOn: boolean | null;
  /** Somebody speaks a voice note. It goes on afterwards. */
  isHeld: boolean;
  /** Why the video cannot play here. */
  error: string | null;
}

/** What a source can do. A missing one has no button. */
export interface PlayerControls {
  play?: () => void;
  pause?: () => void;
  /** Goes to a second and leaves playing or pausing as it is. */
  seek?: (second: number) => void;
  /** For a player that reports nothing: loads it at a second. */
  load?: (second: number) => void;
  setSpeed?: (speed: number) => void;
  setVolume?: (volume: number) => void;
  setMuted?: (isMuted: boolean) => void;
  setCaptions?: (isOn: boolean) => void;
  openSmallWindow?: () => void;
}

const START: PlayerState = {
  isReady: false,
  isPlaying: false,
  isWaiting: false,
  hasStarted: false,
  hasEnded: false,
  positionSec: 0,
  lengthSec: 0,
  speed: 1,
  volume: 1,
  isMuted: false,
  captionsOn: null,
  isHeld: false,
  error: null,
};

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * The one player of a page. A picture attaches its controls and reports what
 * happens; the bar, the chapters, the notes and the questions only know this.
 */
export function createPlayer() {
  let state = START;
  let controls: PlayerControls = {};
  const listeners = new Set<() => void>();
  const inside = (second: number) =>
    Math.max(
      0,
      state.lengthSec > 0 ? Math.min(second, state.lengthSec) : second,
    );

  const set = (patch: Partial<PlayerState>) => {
    const keys = Object.keys(patch) as (keyof PlayerState)[];
    if (keys.every((key) => Object.is(state[key], patch[key]))) return;
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  const seek = (second: number) => {
    if (!controls.seek) return;
    const positionSec = inside(second);
    controls.seek(positionSec);
    set({ positionSec, hasEnded: false });
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    set,
    /** Returns how to take the controls away again. */
    attach(next: PlayerControls) {
      controls = next;
      return () => {
        if (controls !== next) return;
        controls = {};
        set(START);
      };
    },
    can: (what: keyof PlayerControls) => Boolean(controls[what]),
    play: () => controls.play?.(),
    pause: () => controls.pause?.(),
    toggle: () => (state.isPlaying ? controls.pause?.() : controls.play?.()),
    seek,
    skip: (seconds: number) => seek(state.positionSec + seconds),
    /** From a chapter, a note or a question: go there and play. */
    jumpTo(second: number) {
      if (controls.load) {
        controls.load(second);
        set({ positionSec: second });
        return;
      }
      seek(second);
      controls.play?.();
    },
    setSpeed: (speed: number) => controls.setSpeed?.(speed),
    setVolume: (volume: number) => controls.setVolume?.(volume),
    toggleMuted: () => controls.setMuted?.(!state.isMuted),
    toggleCaptions() {
      if (state.captionsOn !== null) controls.setCaptions?.(!state.captionsOn);
    },
    openSmallWindow: () => controls.openSmallWindow?.(),
  };
}

export type Player = ReturnType<typeof createPlayer>;
