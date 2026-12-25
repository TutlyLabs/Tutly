"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

const SlotContext = createContext<HTMLElement | null>(null);

export const SidePanelSlot = SlotContext.Provider;

const WIDE = "(min-width: 1280px)";

export function useWideScreen() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide;
}

/** Renders beside the page on wide screens. Smaller screens show nothing here. */
export function SidePanel({ children }: { children: ReactNode }) {
  const slot = useContext(SlotContext);
  const wide = useWideScreen();
  return slot && wide ? createPortal(children, slot) : null;
}
