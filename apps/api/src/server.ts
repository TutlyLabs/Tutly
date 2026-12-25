import type { Express, RequestHandler } from "express";
import { json, urlencoded } from "body-parser";
import cors from "cors";
import express from "express";

import {
  createLogger,
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

const logger = createLogger("api:http");

/** Logs the route pattern, never the URL, which can carry user data. */
const requestLogging: RequestHandler = (req, res, next) => {
  const requestId = resolveRequestId(req.header(REQUEST_ID_HEADER));
  const startedAt = performance.now();
  res.setHeader(REQUEST_ID_HEADER, requestId);
  runWithRequestContext({ requestId }, () => {
    res.on("finish", () => {
      const route = (req.route as { path?: string } | undefined)?.path;
      if (route?.startsWith("/health/")) return;
      logger.info(
        {
          requestId,
          method: req.method,
          route: route ?? "unmatched",
          status: res.statusCode,
          durationMs: Math.round(performance.now() - startedAt),
        },
        "request completed",
      );
    });
    next();
  });
};

export const createServer = (
  isDraining: () => boolean = () => false,
): Express => {
  const app = express();
  app
    .disable("x-powered-by")
    .use(requestLogging)
    .use(urlencoded({ extended: true }))
    .use(json())
    .use(cors())
    .get("/health/live", (_, res) => {
      res.json({ status: "ok" });
    })
    .get("/health/ready", (_, res) => {
      const draining = isDraining();
      res
        .status(draining ? 503 : 200)
        .json({ status: draining ? "draining" : "ok" });
    })
    .get("/message/:name", (req, res) => {
      return res.json({ message: `hello ${req.params.name}` });
    })
    .get("/status", (_, res) => {
      return res.json({ ok: true });
    });

  return app;
};
