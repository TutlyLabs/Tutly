import { format, stripVTControlCharacters } from "node:util";

import type { Logger } from "@tutly/logger";

const LEVELS = {
  debug: "debug",
  log: "info",
  info: "info",
  warn: "warn",
  error: "error",
} as const;

type Method = keyof typeof LEVELS;

/** Sends what frameworks and libraries print through the structured logger. */
export function installConsoleBridge(
  logger: Logger,
  target: Pick<Console, Method> = console,
) {
  for (const method of Object.keys(LEVELS) as Method[]) {
    target[method] = (...args: unknown[]) => {
      const err = args.find((arg) => arg instanceof Error);
      const objects = args.filter(
        (arg) => arg !== err && typeof arg === "object" && arg !== null,
      );
      const text = args.filter(
        (arg) => arg !== err && (typeof arg !== "object" || arg === null),
      );
      const message = stripVTControlCharacters(format(...text)).trim();
      if (!message && !err && objects.length === 0) return;
      logger[LEVELS[method]](
        {
          ...(err ? { err } : {}),
          ...(objects.length > 0 ? { details: objects } : {}),
        },
        message || "console output",
      );
    };
  }
}
