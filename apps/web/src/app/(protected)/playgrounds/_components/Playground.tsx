"use client";

import {
  type SandpackFiles,
  type SandpackPredefinedTemplate,
  SandpackProvider,
} from "@codesandbox/sandpack-react";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";

import { HTML_STARTER } from "@tutly/utils/playground-starter";

import { useBundlerUrl } from "@/hooks/use-bundler-url";
import type { SessionUser } from "@/lib/auth";
import type { DraftPlace } from "@/lib/drafts/place";

import { DraftProvider } from "./drafts/DraftProvider";
import { DraftStatus } from "./drafts/DraftStatus";
import IDEHeader from "./ide/IDEHeader";
import IDEShell from "./ide/IDEShell";
import { IDEProvider, useIDE } from "./ide/ideStore";
import SubmitAssignment from "./SubmitAssignment";

const titleForTemplate: Partial<Record<SandpackPredefinedTemplate, string>> = {
  static: "HTML · CSS · JS Studio",
  react: "React Studio",
  "react-ts": "React + TS Studio",
  vue: "Vue Studio",
  angular: "Angular Studio",
  svelte: "Svelte Studio",
  vanilla: "Vanilla Studio",
  "vanilla-ts": "Vanilla TS Studio",
  nextjs: "Next.js Studio",
  vite: "Vite Studio",
};

type PlaygroundProps = {
  assignmentId?: string;
  initialFiles?: SandpackFiles;
  template?: SandpackPredefinedTemplate;
  currentUser: SessionUser;
  /** Where unfinished code is kept; left out where nothing should be saved. */
  draftPlace?: DraftPlace | null;
};

const canWriteAll = () => true;

const Playground = ({
  assignmentId,
  initialFiles,
  template = "static",
  currentUser,
  draftPlace = null,
}: PlaygroundProps) => {
  const bundlerUrl = useBundlerUrl();
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const startingFiles = useMemo(
    () => initialFiles ?? HTML_STARTER,
    [initialFiles],
  );
  const title = titleForTemplate[template] ?? "Studio";
  const sandpackTheme = resolvedTheme === "dark" ? "dark" : "light";

  if (!mounted) return null;

  return (
    <DraftProvider
      place={draftPlace}
      userId={currentUser.id}
      starter={startingFiles}
      canWrite={canWriteAll}
    >
      {(files) => (
        <SandpackProvider
          files={files}
          template={template}
          theme={sandpackTheme}
          options={{ bundlerURL: bundlerUrl }}
        >
          <IDEProvider>
            <AutoOpenEntry startingFiles={startingFiles} template={template} />
            <div className="bg-background fixed inset-0 z-[55] flex flex-col">
              <IDEShell
                template={template}
                topBar={
                  <IDEHeader
                    title={title}
                    rightSlot={
                      <>
                        <DraftStatus projectName={title} />
                        {assignmentId ? (
                          <SubmitAssignment
                            currentUser={currentUser}
                            assignmentId={assignmentId}
                          />
                        ) : null}
                      </>
                    }
                  />
                }
              />
            </div>
          </IDEProvider>
        </SandpackProvider>
      )}
    </DraftProvider>
  );
};

function AutoOpenEntry({
  startingFiles,
  template,
}: {
  startingFiles: SandpackFiles;
  template: SandpackPredefinedTemplate;
}) {
  const { openFile, state } = useIDE();

  useEffect(() => {
    if (state.layout.type === "pane" && state.layout.tabs.length > 0) return;
    const preferred =
      template === "static"
        ? ["/index.html", "/index.js", "/styles.css"]
        : [
            "/App.tsx",
            "/App.jsx",
            "/src/App.tsx",
            "/src/App.jsx",
            "/index.tsx",
            "/index.js",
          ];
    const first =
      preferred.find((p) => startingFiles[p]) ?? Object.keys(startingFiles)[0];
    if (first) openFile(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

export default Playground;
