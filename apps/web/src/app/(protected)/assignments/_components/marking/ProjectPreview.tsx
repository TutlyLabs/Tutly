"use client";

import { useMemo } from "react";
import {
  SandpackPreview,
  SandpackProvider,
  type SandpackProviderProps,
} from "@codesandbox/sandpack-react";

import { useBundlerUrl } from "@/hooks/use-bundler-url";

/** A running project, with the files of one hand-in. */
export default function ProjectPreview({
  template,
}: {
  /** The project of the assignment, already with the files of the student. */
  template: SandpackProviderProps;
}) {
  const bundlerURL = useBundlerUrl();
  const props = useMemo(
    () => ({
      ...template,
      options: { ...template.options, bundlerURL, autorun: true },
    }),
    [template, bundlerURL],
  );
  return (
    <SandpackProvider {...props} className="!h-full" theme="light">
      <SandpackPreview
        className="!h-full"
        showNavigator={false}
        showOpenInCodeSandbox={false}
        showRefreshButton
      />
    </SandpackProvider>
  );
}
