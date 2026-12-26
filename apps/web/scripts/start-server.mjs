import { installGracefulShutdown } from "./graceful-shutdown.mjs";
import { requireSecrets } from "./require-secrets.mjs";

requireSecrets();

installGracefulShutdown({
  drainMs: Number(process.env.SHUTDOWN_DRAIN_MS ?? 10_000),
  closeMs: 15_000,
});

await import(new URL("../server.js", import.meta.url).href);
