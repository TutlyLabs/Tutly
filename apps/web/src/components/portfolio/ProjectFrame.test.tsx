import { SandpackPreview, SandpackProvider } from "@codesandbox/sandpack-react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/hooks/use-bundler-url", () => ({ useBundlerUrl: () => undefined }));

import { RUNNER_CLASSES } from "./ProjectFrame";

it("still finds the parts of the runner that it changes", () => {
  const page = renderToStaticMarkup(
    <SandpackProvider template="react" options={{ classes: RUNNER_CLASSES }}>
      <SandpackPreview />
    </SandpackProvider>,
  )
    .replaceAll("&amp;", "&")
    .replaceAll("&gt;", ">");
  for (const [part, classes] of Object.entries(RUNNER_CLASSES)) {
    expect(page).toContain(`${part} ${classes}`);
  }
});
