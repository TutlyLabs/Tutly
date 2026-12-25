import { createLogger } from "@tutly/logger";

import { createServer } from "./server";

const logger = createLogger("api:server");
const port = process.env.PORT || 4242;
let draining = false;
const server = createServer(() => draining).listen(port, () => {
  logger.info({ port }, "api running");
});

process.on("SIGTERM", () => {
  if (draining) return;
  draining = true;
  logger.info("shutting down");
  setTimeout(
    () => server.close(() => process.exit(0)),
    Number(process.env.SHUTDOWN_DRAIN_MS ?? 5_000),
  );
});
