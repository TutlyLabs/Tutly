import type { Instrumentation } from "next";

import { createLogger } from "@tutly/logger";
import { resolveConfig } from "@tutly/telemetry/config";

import { installConsoleBridge } from "./console-bridge";

const logger = createLogger("web:server");

interface Lifecycle {
  draining: boolean;
  shutdownHooks: (() => unknown)[];
}

function onShutdown(hook: () => unknown) {
  const holder = globalThis as unknown as Record<symbol, Lifecycle | undefined>;
  const lifecycle = (holder[Symbol.for("tutly.lifecycle")] ??= {
    draining: false,
    shutdownHooks: [],
  });
  lifecycle.shutdownHooks.push(hook);
}

export async function startInstrumentation() {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.NODE_ENV === "production") {
    installConsoleBridge(createLogger("web:console"));
  }

  const config = resolveConfig();
  if (!config) return;
  try {
    // Our own outbound spans cover fetch.
    process.env.NEXT_OTEL_FETCH_DISABLED = "1";
    const { startTelemetry } = await import("@tutly/telemetry");
    const telemetry = startTelemetry({
      serviceName: "tutly-web",
      serviceVersion: process.env.APP_VERSION,
      onWarning: (message) => logger.warn({ message }, "telemetry problem"),
    });
    if (telemetry) onShutdown(telemetry.shutdown);
    logger.info({ ...config }, "telemetry started");
  } catch (err) {
    logger.error({ err }, "telemetry failed to start; continuing without it");
  }
}

export const logRequestError = (
  ...[error, request, context]: Parameters<Instrumentation.onRequestError>
) => {
  const requestId = request.headers["x-request-id"];
  logger.error(
    {
      err: error,
      method: request.method,
      route: context.routePath,
      routeType: context.routeType,
      ...(typeof requestId === "string" ? { requestId } : {}),
    },
    "request failed",
  );
};
