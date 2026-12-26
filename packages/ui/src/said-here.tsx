"use client";

import { useEffect } from "react";

import { takeBackReport } from "./toast-store";

/** In a page that shows a failure itself, so that nobody reads it twice. */
export function SaidHere() {
  useEffect(takeBackReport, []);
  return null;
}
