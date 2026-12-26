import { useEffect } from "react";

import { isCapacitorBuild } from "@/lib/native";

/** After the first rush, when everything the page needs has arrived. */
const AFTER_MS = 4_000;

const filesOfThisPage = () => [
  ...new Set(
    performance
      .getEntriesByType("resource")
      .map(({ name }) => new URL(name))
      .filter(
        ({ origin, pathname }) =>
          origin === window.location.origin &&
          pathname.startsWith("/_next/static/"),
      )
      .map(({ pathname, search }) => pathname + search),
  ),
];

/**
 * Lets the browser open this page without a connection. The phone app brings
 * its pages along and does not need it.
 */
export function useOfflineHome() {
  useEffect(() => {
    if (isCapacitorBuild || process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const timer = setTimeout(() => {
      // It is an extra: without it the page works as long as there is a network.
      void navigator.serviceWorker
        .register("/offline-home.js", { scope: "/dashboard" })
        .then(async (registration) => {
          const worker =
            registration.active ??
            (await navigator.serviceWorker.ready).active ??
            registration.waiting;
          worker?.postMessage({ keepHome: filesOfThisPage() });
        })
        .catch(() => undefined);
    }, AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
}
