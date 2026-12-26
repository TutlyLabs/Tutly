import { SandpackPreview, SandpackProvider } from "@codesandbox/sandpack-react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/hooks/use-bundler-url", () => ({ useBundlerUrl: () => undefined }));

import { ONLY_ERRORS } from "./ProjectFrame";

it("keeps everything but errors of the runner off the project", () => {
  const [[container, ours]] = Object.entries(ONLY_ERRORS) as [[string, string]];
  const page = renderToStaticMarkup(
    <SandpackProvider template="react" options={{ classes: ONLY_ERRORS }}>
      <SandpackPreview />
    </SandpackProvider>,
  )
    .replaceAll("&amp;", "&")
    .replaceAll("&gt;", ">");
  const around = page.split("<iframe")[0]!;
  const last = around.slice(around.lastIndexOf("<div"));
  expect(last).toContain(container);
  expect(last).toContain(ours);
});
