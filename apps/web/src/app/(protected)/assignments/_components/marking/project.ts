import type { Project } from "@/components/portfolio/types";
import type { SandpackTemplate } from "@tutly/api/lib/template-policy";
import { isTemplateOnly } from "@tutly/api/lib/template-policy";

/** The project of one hand-in, ready to run: without its tests. */
export function projectFrom({
  template = "static",
  files = {},
  customSetup = {},
  options,
}: SandpackTemplate): Project {
  const links: unknown = options?.externalResources;
  return {
    template,
    customSetup,
    files: Object.fromEntries(
      Object.entries(files)
        .filter(([path, file]) => !isTemplateOnly(path, file))
        .map(([path, file]) => [
          path,
          typeof file === "string" ? file : (file.code ?? ""),
        ]),
    ),
    externalResources: Array.isArray(links)
      ? links.filter((link) => typeof link === "string")
      : [],
  };
}
