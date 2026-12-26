"use client";

import { useSandpack } from "@codesandbox/sandpack-react";
import { useEffect, useRef } from "react";

/**
 * The sandbox leaves out what changes while it is building, and then shows the
 * result of older code. This sends the latest code once it is ready again.
 */
export function CatchUp() {
  const { sandpack, listen } = useSandpack();
  const latest = useRef(sandpack);
  useEffect(() => {
    latest.current = sandpack;
  });
  useEffect(
    () =>
      listen(({ type }) => {
        if (type !== "done") return;
        // The sandbox itself has to hear of it first.
        setTimeout(() => {
          const { clients, files, environment } = latest.current;
          for (const client of Object.values(clients)) {
            if (client.status !== "done") continue;
            if (client.sandboxSetup.files === files) continue;
            client.updateSandbox({ files, template: environment });
          }
        });
      }),
    [listen],
  );
  return null;
}
