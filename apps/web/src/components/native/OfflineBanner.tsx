"use client";

import { WifiOff } from "lucide-react";

import { useLook } from "@/lib/use-look";

import { useOnline } from "./use-online";

export default function OfflineBanner() {
  const online = useOnline();
  // The new shell has a line of its own, which covers nothing.
  const isInShell = useLook() === "new";
  if (online || isInShell) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-destructive text-destructive-foreground fixed top-[env(safe-area-inset-top)] right-0 left-0 z-[60] flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>You&apos;re offline. Changes will sync when you reconnect.</span>
    </div>
  );
}
