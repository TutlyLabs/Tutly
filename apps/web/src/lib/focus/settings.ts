import { useSyncExternalStore } from "react";

import type { SoundName } from "./sounds";

export interface FocusSettings {
  minutes: number;
  rest: number;
  sound: SoundName | null;
  /** 0 to 1. */
  volume: number;
}

const KEY = "tutly:focus";
const USUAL: FocusSettings = { minutes: 25, rest: 5, sound: null, volume: 0.5 };

function read(): FocusSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as object;
    return { ...USUAL, ...stored };
  } catch {
    return USUAL;
  }
}

let current: FocusSettings | null = null;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach((listener) => listener());

const hear = ({ key }: StorageEvent) => {
  if (key !== KEY) return;
  current = null;
  publish();
};

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", hear);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", hear);
  };
}

export const focusSettings = () => (current ??= read());

/** Kept on this device: how long, and which sound. */
export const useFocusSettings = () =>
  useSyncExternalStore(subscribe, focusSettings, () => USUAL);

export function changeFocusSettings(change: Partial<FocusSettings>) {
  current = { ...focusSettings(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // It holds until the page is closed.
  }
  publish();
}
