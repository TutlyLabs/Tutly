"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

function watch(changed: () => void) {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
}

/** Whether there is no network. `onBack` runs once when it returns. */
export function useOffline(onBack?: () => void) {
  const isOffline = useSyncExternalStore(
    watch,
    () => !navigator.onLine,
    () => false,
  );
  const wasOffline = useRef(false);
  useEffect(() => {
    if (wasOffline.current && !isOffline) onBack?.();
    wasOffline.current = isOffline;
  }, [isOffline, onBack]);
  return isOffline;
}
