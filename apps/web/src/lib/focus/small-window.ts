import { useSyncExternalStore } from "react";

interface PictureInPicture {
  requestWindow: (size: { width: number; height: number }) => Promise<Window>;
}

const pictureInPicture = () =>
  (globalThis as { documentPictureInPicture?: PictureInPicture })
    .documentPictureInPicture;

export const canHaveSmallWindow = () => pictureInPicture() !== undefined;

let current: Window | null = null;
const listeners = new Set<() => void>();
const show = (next: Window | null) => {
  current = next;
  listeners.forEach((listener) => listener());
};

/** A window that stays on top of other programs. It lives as long as the tab. */
export async function openSmallWindow() {
  const opened = await pictureInPicture()
    ?.requestWindow({ width: 290, height: 72 })
    .catch(() => null);
  if (!opened) return;
  const { head, documentElement: root } = opened.document;
  for (const style of document.querySelectorAll(
    'style, link[rel="stylesheet"]',
  ))
    head.append(style.cloneNode(true));
  for (const { name, value } of document.documentElement.attributes)
    root.setAttribute(name, value);
  opened.addEventListener("pagehide", () => show(null));
  show(opened);
}

export const closeSmallWindow = () => current?.close();

export const useSmallWindow = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => current,
    () => null,
  );
