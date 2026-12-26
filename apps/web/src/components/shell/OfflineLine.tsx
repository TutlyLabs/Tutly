import { WifiOff } from "lucide-react";

import { useOnline } from "@/components/native/use-online";

/** Goes away by itself. Changes wait in the open page until then. */
export function OfflineLine() {
  const online = useOnline();
  return (
    <div
      role="status"
      // A page that says it in its own words is enough.
      className="shrink-0 px-4 md:pr-10 md:pl-7 [:root:has([data-offline-note])_&]:hidden"
    >
      {!online && (
        <p className="bg-panel rounded-box text-small mb-3 flex items-start gap-2.5 px-4 py-2.5">
          <WifiOff
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
            aria-hidden
          />
          You are offline. Keep this page open: your changes are saved when you
          are back.
        </p>
      )}
    </div>
  );
}
