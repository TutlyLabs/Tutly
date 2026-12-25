import { resolveConfig } from "@tutly/telemetry/config";

import { logger } from "./logger.js";

// Imported first, so that everything loaded after it can be traced.
export const telemetry = resolveConfig()
  ? (await import("@tutly/telemetry")).startTelemetry({
      serviceName: "tutly-runner-orchestrator",
      serviceVersion: process.env.APP_VERSION,
      internal: true,
      onWarning: (message) => logger.warn({ message }, "telemetry problem"),
    })
  : null;

export async function flushTelemetry(): Promise<void> {
  if (!telemetry) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    telemetry.shutdown(),
    new Promise((resolve) => {
      timer = setTimeout(resolve, 2_000);
    }),
  ]);
  clearTimeout(timer);
}
