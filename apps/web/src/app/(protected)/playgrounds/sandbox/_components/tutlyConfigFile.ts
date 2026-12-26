// Round-trip helpers for the synthetic `/tutly.json` file shown in the
// instructor's Sandpack tree. Mirrors split/join in @tutly/storage.

import type { SandpackProps } from "@codesandbox/sandpack-react";

export const TUTLY_CONFIG_PATH = "/tutly.json";

type FileMeta = Record<string, Record<string, unknown>>;

// Pulls per-file meta out of `files` into a top-level `fileMeta` block —
// matches the on-disk sidecar shape.
export function buildTutlyConfigContent(template: SandpackProps): string {
  const fileMeta: FileMeta = {};
  const files = (template.files ?? {}) as Record<string, unknown>;
  for (const [path, entry] of Object.entries(files)) {
    if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      const meta: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(e)) {
        if (k === "code") continue;
        meta[k] = v;
      }
      if (Object.keys(meta).length > 0) fileMeta[path] = meta;
    }
  }
  // Always include showFileExplorer so instructors can see the knob exists.
  const existingOptions = (template.options ?? {}) as Record<string, unknown>;
  const options: Record<string, unknown> = {
    ...existingOptions,
    showFileExplorer: existingOptions.showFileExplorer ?? false,
  };
  const config: Record<string, unknown> = {
    template: template.template,
    options,
    customSetup: template.customSetup,
  };
  if (Object.keys(fileMeta).length > 0) config.fileMeta = fileMeta;
  return JSON.stringify(config, null, 2);
}

/** The reverse of `buildTutlyConfigContent`: puts the flags back on the files. */
export function applyFileMeta(
  files: Record<string, { code: string } | string>,
  fileMeta: unknown,
) {
  const flags = (fileMeta ?? {}) as FileMeta;
  return Object.fromEntries(
    Object.entries(files).map(([path, file]) => [
      path,
      {
        code: typeof file === "string" ? file : file.code,
        ...flags[path],
      },
    ]),
  );
}

export type ParsedTutlyConfig =
  | { ok: true; config: Record<string, unknown> }
  | { ok: false; error: string };

export function parseTutlyConfig(raw: string): ParsedTutlyConfig {
  try {
    const config = JSON.parse(raw) as Record<string, unknown>;
    return { ok: true, config };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof SyntaxError
          ? `tutly.json: ${err.message}`
          : "tutly.json: invalid",
    };
  }
}

export const HIDDEN_PATH_RE = /(^|\/)__hidden__(\/|$)/i;
// Mirrors isSolutionPath in template-policy.ts — keep in sync.
export const SOLUTION_PATH_RE = /^\/solution(\/|\.|$)|\.solution\./i;

/** The files that students never get, by their path or by their switch. */
export function hiddenFrom(paths: string[], rawConfig: string): Set<string> {
  const parsed = parseTutlyConfig(rawConfig);
  const flags = ((parsed.ok && parsed.config.fileMeta) || {}) as FileMeta;
  return new Set(
    paths.filter(
      (path) =>
        HIDDEN_PATH_RE.test(path) ||
        SOLUTION_PATH_RE.test(path) ||
        flags[path]?.hidden === true,
    ),
  );
}

/** Flags follow their file to its new path, so a hidden test stays hidden. */
export function moveFlags(
  rawConfig: string,
  moves: Record<string, string>,
): string {
  const parsed = parseTutlyConfig(rawConfig);
  if (!parsed.ok) return rawConfig;
  const { fileMeta, options, ...config } = parsed.config as {
    fileMeta?: FileMeta;
    options?: { visibleFiles?: string[]; activeFile?: string };
  };
  const moved = (path: string) => moves[path] ?? path;
  return JSON.stringify(
    {
      ...config,
      options: options && {
        ...options,
        visibleFiles: options.visibleFiles?.map(moved),
        activeFile: options.activeFile && moved(options.activeFile),
      },
      fileMeta:
        fileMeta &&
        Object.fromEntries(
          Object.entries(fileMeta).map(([path, flags]) => [moved(path), flags]),
        ),
    },
    null,
    2,
  );
}

/** A copy of a file starts with the same flags. */
export function copyFlags(rawConfig: string, from: string, to: string): string {
  const parsed = parseTutlyConfig(rawConfig);
  const fileMeta = (parsed.ok ? parsed.config.fileMeta : null) as
    | FileMeta
    | null
    | undefined;
  if (!parsed.ok || !fileMeta?.[from]) return rawConfig;
  return JSON.stringify(
    { ...parsed.config, fileMeta: { ...fileMeta, [to]: fileMeta[from] } },
    null,
    2,
  );
}
