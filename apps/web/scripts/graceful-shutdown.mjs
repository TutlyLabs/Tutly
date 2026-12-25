import { setTimeout as sleep } from "node:timers/promises";

const LIFECYCLE = Symbol.for("tutly.lifecycle");

export function getLifecycle() {
  return (globalThis[LIFECYCLE] ??= { draining: false, shutdownHooks: [] });
}

/**
 * On SIGTERM: report not-ready, keep serving while the proxy notices, then let
 * the server's own handler finish open requests and close.
 */
export function installGracefulShutdown({
  drainMs,
  closeMs,
  proc = process,
  pollMs = 50,
}) {
  const lifecycle = getLifecycle();
  let closeServer = [];

  const onSigterm = async () => {
    if (lifecycle.draining) return;
    lifecycle.draining = true;

    const exit = proc.exit.bind(proc);
    let exiting = false;
    proc.exit = (code) => {
      if (exiting) return;
      exiting = true;
      void Promise.race([
        Promise.allSettled(lifecycle.shutdownHooks.map(async (hook) => hook())),
        sleep(2_000),
      ]).then(() => exit(code));
    };

    await sleep(drainMs);
    setTimeout(() => proc.exit(1), closeMs).unref();
    for (const handler of closeServer) handler("SIGTERM");
  };

  // The server registers its handler once it is listening.
  const takeOver = setInterval(() => {
    const handlers = proc.listeners("SIGTERM");
    if (handlers.length === 0) return;
    clearInterval(takeOver);
    closeServer = handlers;
    for (const handler of handlers) proc.removeListener("SIGTERM", handler);
    proc.on("SIGTERM", onSigterm);
  }, pollMs);

  return () => clearInterval(takeOver);
}
