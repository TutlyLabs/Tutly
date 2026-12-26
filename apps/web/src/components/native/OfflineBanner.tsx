"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import { isNative } from "@/lib/native";

export default function OfflineBanner() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let cleanup: (() => void) | undefined;

    if (!isNative()) {
      const update = () => setOnline(navigator.onLine);
      update();
      window.addEventListener("online", update);
      window.addEventListener("offline", update);
      cleanup = () => {
        window.removeEventListener("online", update);
        window.removeEventListener("offline", update);
      };
      return cleanup;
    }

    let removeListener: (() => Promise<void>) | undefined;
    void (async () => {
      const { Network } = await import("@capacitor/network");
      const status = await Network.getStatus();
      setOnline(status.connected);
      const sub = await Network.addListener("networkStatusChange", (s) => {
        setOnline(s.connected);
      });
      removeListener = sub.remove;
    })();
    return () => {
      void removeListener?.();
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-destructive text-destructive-foreground look:top-auto look:right-auto look:bottom-(--toast-bottom) look:left-1/2 look:-translate-x-1/2 look:rounded-full look:bg-foreground look:text-background look:py-2 look:text-small fixed top-[env(safe-area-inset-top)] right-0 left-0 z-[60] flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium [:root:has([data-offline-note])_&]:hidden"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>No connection</span>
    </div>
  );
}
