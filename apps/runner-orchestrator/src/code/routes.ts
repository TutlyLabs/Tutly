import type { RequestHandler } from "express";
import { json, Router } from "express";
import { z } from "zod";

import type { CodeRun, Language } from "@tutly/utils/code-run";
import {
  LANGUAGE_IDS,
  MAX_MEMORY_MB,
  MAX_SECONDS,
} from "@tutly/utils/code-run";

import type { createLane } from "./lane.js";
import { installedLanguages } from "./languages.js";

const MAX_WAIT_SECONDS = 25;
const MAX_TIME_FACTOR = 4;

const fileName = z.string().regex(/^[A-Za-z][\w.-]{0,99}$/);

/** Only what this server relies on. The web app has checked the rest. */
const runSchema = z.looseObject({
  owner: z.string().min(1),
  language: z.enum(LANGUAGE_IDS as [Language, ...Language[]]),
  files: z.record(fileName, z.string()),
  tests: z.array(z.looseObject({ id: z.string() })).max(500),
  limits: z.object({
    timeMs: z
      .number()
      .positive()
      .max(MAX_SECONDS * MAX_TIME_FACTOR * 1000),
    memoryMb: z.number().positive().max(MAX_MEMORY_MB),
    outputKb: z.number().positive().max(1024),
  }),
});

export function codeRoutes(
  lane: ReturnType<typeof createLane>,
  checkSecret: RequestHandler,
) {
  const router = Router();
  router.post("/runs", checkSecret, json({ limit: "10mb" }), (req, res) => {
    const parsed = runSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: z.prettifyError(parsed.error) });
      return;
    }
    const { owner, ...run } = parsed.data;
    res.json({ id: lane.addTry(run as unknown as CodeRun, owner) });
  });

  router.get("/runs/:id", checkSecret, async (req, res) => {
    const { owner = "", wait = "0" } = req.query as Record<string, string>;
    const seconds = Math.min(Number(wait) || 0, MAX_WAIT_SECONDS);
    const state = await lane.read(String(req.params.id), owner, seconds * 1000);
    if (state) res.json(state);
    else res.status(404).json({ error: "unknown run" });
  });

  router.get("/languages", checkSecret, (_req, res) => {
    res.json(installedLanguages());
  });
  return router;
}
