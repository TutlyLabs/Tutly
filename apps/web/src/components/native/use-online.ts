import { useEffect, useState } from "react";

import { isNative } from "@/lib/native";

/** The phone app asks the system, because its browser often guesses wrong. */
export function useOnline() {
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

  return online;
}
