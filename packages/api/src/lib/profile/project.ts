import { z } from "zod";

import type { submissionMode } from "@tutly/db/browser";

import type { SandpackTemplate } from "../template-policy";
import { isTemplateOnly, mergeForAudience } from "../template-policy";

export const PROJECT_LIMITS = { files: 100, bytes: 512 * 1024 } as const;

const filesSchema = z.record(z.string().min(1).max(200), z.string());

/** What a visitor needs to run a project, and nothing else. */
export const projectSchema = z.object({
  template: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, "Unknown template"),
  files: filesSchema,
  customSetup: z
    .object({
      dependencies: z.record(z.string(), z.string()),
      devDependencies: z.record(z.string(), z.string()),
      entry: z.string(),
      environment: z.string(),
    })
    .partial()
    .catch({}),
  externalResources: z.array(z.url({ protocol: /^https$/ })).catch([]),
});
export type Project = z.infer<typeof projectSchema>;

const TEMPLATE_OF: Partial<Record<string, string>> = {
  HTML_CSS_JS: "static",
  REACT: "react",
};

/** Work of these kinds is code that runs in the browser. */
export const RUNS_IN_BROWSER: submissionMode[] = [
  "HTML_CSS_JS",
  "REACT",
  "SANDBOX",
];

const codeOf = (file: unknown) =>
  typeof file === "string"
    ? file
    : String((file as { code?: unknown } | null)?.code ?? "");

/** Files in any of the shapes they are stored in, as plain texts. */
export const textsOf = (files: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries((files ?? {}) as Record<string, unknown>).map(
      ([path, file]) => [path, codeOf(file)],
    ),
  );

/**
 * The student's code on top of the starter files. Tests, solutions and hidden
 * files of the assignment are left out, also those that students can see.
 */
export function projectOf(
  mode: string,
  template: SandpackTemplate | null,
  handedIn: Record<string, unknown>,
): Project {
  const starter = template?.files ?? {};
  const own = textsOf(handedIn);
  const merged = mergeForAudience(template ?? {}, own, "student");
  const files = Object.entries(merged.files ?? {})
    .filter(([path]) => !isTemplateOnly(path, starter[path]))
    .map(([path, file]) => [path, codeOf(file)]);
  return projectSchema.parse({
    template: template?.template ?? TEMPLATE_OF[mode] ?? "static",
    files: Object.fromEntries(files),
    customSetup: template?.customSetup ?? {},
    externalResources: template?.options?.externalResources ?? [],
  });
}

/** Why a project cannot be shown, in words for the student. */
export function projectProblem({ files }: Project): string | null {
  const count = Object.keys(files).length;
  if (count === 0) return "This work has no files to run";
  if (count > PROJECT_LIMITS.files)
    return `A project can have at most ${PROJECT_LIMITS.files} files`;
  if (Buffer.byteLength(JSON.stringify(files)) > PROJECT_LIMITS.bytes)
    return `A project can be at most ${PROJECT_LIMITS.bytes / 1024} KB`;
  return null;
}
