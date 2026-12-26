import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Picture and bar together. An iPhone gives no element the full screen, so
 * there the frame covers the page instead.
 */
export function useFullScreen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [mode, setMode] = useState<"SCREEN" | "PAGE" | null>(null);

  useEffect(() => {
    const onChange = () =>
      setMode((before) => {
        if (document.fullscreenElement === ref.current) return "SCREEN";
        return before === "SCREEN" ? null : before;
      });
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (mode !== "PAGE") return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMode(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mode]);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    setMode((before) => {
      if (before === "PAGE") return null;
      const element = ref.current;
      if (!element?.requestFullscreen) return "PAGE";
      element.requestFullscreen().catch(() => setMode("PAGE"));
      return before;
    });
  }, []);

  return { ref, mode, toggle };
}
