"use client";

import { useSyncExternalStore } from "react";

import { DEFAULT_LOOK, type Look } from "./look";

const never = () => () => undefined;

export const currentLook = (): Look =>
  document.documentElement.dataset.look === "new" ? "new" : "today";

/** The look of this page load. It never changes while the page is open. */
export const useLook = () =>
  useSyncExternalStore(never, currentLook, () => DEFAULT_LOOK);
