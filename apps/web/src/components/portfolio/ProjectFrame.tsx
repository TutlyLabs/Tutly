"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  SandpackPredefinedTemplate,
  SandpackSetup,
} from "@codesandbox/sandpack-react";
import {
  SandpackPreview,
  SandpackProvider,
  useSandpack,
} from "@codesandbox/sandpack-react";

import { useBundlerUrl } from "@/hooks/use-bundler-url";

import type { Project } from "./types";

/** Tells when the project shows its first screen, or an error of its own. */
function Watch({ onReady }: { onReady: () => void }) {
  const { listen } = useSandpack();
  useEffect(
    () => listen((message) => message.type === "done" && onReady()),
    [listen, onReady],
  );
  return null;
}

/**
 * `RunProject` covers the project until it runs. The cover of the runner can
 * miss the end and lie on it for good, so only errors may cover it. Most pages
 * expect white below them, where the playground makes the runner dark.
 */
export const RUNNER_CLASSES = {
  "sp-preview-container": "[&>div:not(.sp-error)]:hidden!",
  "sp-preview-iframe": "bg-white!",
};

/** A project with packages. It is put together in the browser. */
export default function ProjectFrame({
  project,
  onReady,
  withDialogs,
}: {
  project: Project;
  onReady: () => void;
  withDialogs: boolean;
}) {
  const bundlerUrl = useBundlerUrl();
  const options = useMemo(
    () => ({
      bundlerURL:
        bundlerUrl && !withDialogs ? withoutWindows(bundlerUrl) : bundlerUrl,
      externalResources: project.externalResources,
      classes: RUNNER_CLASSES,
    }),
    [bundlerUrl, withDialogs, project.externalResources],
  );
  // The address of the bundler is only known in the browser.
  const [isMounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!isMounted) return null;
  return (
    <SandpackProvider
      template={project.template as SandpackPredefinedTemplate}
      files={project.files}
      customSetup={project.customSetup as SandpackSetup}
      options={options}
      style={{ height: "100%" }}
    >
      <Watch onReady={onReady} />
      <SandpackPreview
        // Without this it opens the start page of our own address.
        startRoute=""
        showOpenInCodeSandbox={false}
        showOpenNewtab={false}
        showRefreshButton={false}
        style={{ height: "100%", border: 0 }}
      />
    </SandpackProvider>
  );
}

/** For visitors: no new windows, dialogs or downloads, see `relay.html`. */
const withoutWindows = (url: string) =>
  `${url}${url.includes("?") ? "&" : "?"}closed=1`;
