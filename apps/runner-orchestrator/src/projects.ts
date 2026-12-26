import type { ClaimedRun } from "./callback.js";

type File = string | { code?: string };

export interface Project {
  template?: string;
  options?: Record<string, unknown>;
  files: Record<string, { code: string }>;
}

export interface Projects {
  /** The work with the tests that students can read. */
  visible: Project;
  /** The same work with the hidden tests only. */
  hidden: Project | null;
}

/** Only loads packages. It is ours, so it is not in any result. */
export const PACKAGES_FILE = "/packages-of-this-assignment.test.js";

const TEST_FILE = /\.(test|spec)\.[tj]sx?$/;

function toProject(source: {
  template?: string;
  options?: Record<string, unknown>;
  files?: Record<string, File>;
}): Project {
  const files = Object.entries(source.files ?? {}).flatMap(([path, file]) => {
    const absolute = path.startsWith("/") ? path : `/${path}`;
    // Nothing outside the project.
    if (absolute.includes("\0") || absolute.split("/").includes("..")) {
      return [];
    }
    const code = typeof file === "string" ? file : (file.code ?? "");
    return [[absolute, { code }] as const];
  });
  return {
    template: source.template ?? "vanilla",
    options: source.options,
    files: Object.fromEntries(files),
  };
}

const importsOf = (code: string) =>
  [
    ...code.matchAll(
      /(?:\bfrom|\bimport|\brequire\s*\()\s*["']([^"'./][^"']*)["']/g,
    ),
  ].map(([, name]) => name!);

/**
 * The hidden tests have no network, so what only they need is loaded in the
 * first run. The names are in `package.json` for everybody to read.
 */
function withPackagesOf(visible: Project, hidden: Project): Project {
  const importsIn = (files: [string, { code: string }][]) =>
    files.flatMap(([, { code }]) => importsOf(code));
  const known = new Set(importsIn(Object.entries(visible.files)));
  const needed = importsIn(
    Object.entries(hidden.files).filter(([path]) => !(path in visible.files)),
  );
  const missing = [...new Set(needed)].filter((name) => !known.has(name));
  if (missing.length === 0) return visible;
  const code = [
    ...missing.map((name) => `import ${JSON.stringify(name)};`),
    'it("has them", () => {});',
  ].join("\n");
  return { ...visible, files: { ...visible.files, [PACKAGES_FILE]: { code } } };
}

export function projectsOf(run: ClaimedRun): Projects {
  if (!run.projects) {
    // A web app from before the split sends everything in one.
    const { sandboxTemplate } = run.assignment;
    const template = sandboxTemplate
      ? (JSON.parse(
          Buffer.from(sandboxTemplate, "base64").toString("utf-8"),
        ) as Parameters<typeof toProject>[0])
      : { files: run.submission.data };
    return { visible: toProject(template), hidden: null };
  }
  const visible = toProject(run.projects.visible);
  const hidden = run.projects.hidden && toProject(run.projects.hidden);
  return {
    visible: hidden ? withPackagesOf(visible, hidden) : visible,
    hidden,
  };
}

/** Roughly, for a run in which the tests themselves could not say it. */
export const countTests = ({ files }: Project) =>
  Object.entries(files)
    .filter(([path]) => TEST_FILE.test(path))
    .reduce(
      (sum, [, { code }]) =>
        sum + (code.match(/\b(it|test)(\.\w+)*\s*\(/g)?.length ?? 0),
      0,
    ) || 1;
