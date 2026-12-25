import { db } from "@tutly/db";
import { createHealth, pingDatabase, schemaCheck } from "@tutly/db/health";
import { createLogger } from "@tutly/logger";

const logger = createLogger("web:health");

interface Lifecycle {
  draining: boolean;
}

/** Set by `scripts/graceful-shutdown.mjs`, which runs outside the bundle. */
const lifecycle = () =>
  (globalThis as unknown as Record<symbol, Lifecycle | undefined>)[
    Symbol.for("tutly.lifecycle")
  ];

export const health = createHealth({
  checks: {
    database: () => pingDatabase(db),
    ...(process.env.HEALTH_SKIP_SCHEMA_CHECK === "true"
      ? {}
      : { schema: schemaCheck(db) }),
  },
  isDraining: () => lifecycle()?.draining ?? false,
  onFailure: (check, err) =>
    logger.error({ check, err }, "readiness check failed"),
});
