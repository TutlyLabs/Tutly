"use client";

import {
  type SandpackFiles,
  type SandpackPredefinedTemplate,
  SandpackProvider,
  useSandpack,
} from "@codesandbox/sandpack-react";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";

import { HTML_STARTER } from "@tutly/utils/playground-starter";

import { useBundlerUrl } from "@/hooks/use-bundler-url";
import type { SessionUser } from "@/lib/auth";
import type { DraftPlace } from "@/lib/drafts/place";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

import { DraftProvider } from "./drafts/DraftProvider";
import { DraftStatus } from "./drafts/DraftStatus";
import { AssignmentFirst } from "./ide/AssignmentFirst";
import { filesToOpen } from "./ide/filesToOpen";
import IDEHeader from "./ide/IDEHeader";
import IDEShell from "./ide/IDEShell";
import { IDEProvider, useIDE } from "./ide/ideStore";
import { sandpackThemeOf } from "./sandpack-theme";
import { kindOf } from "./start/kinds";
import { CopyButton, SharedBy } from "./studio/CopyButton";
import { type Studio, StudioFrame } from "./studio/StudioBar";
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
  /** Somebody else's, opened by link. */
  shared?: { template: string; title: string | null; by: string };
};

const canWriteAll = () => true;

const Playground = ({
  assignmentId,
  initialFiles,
  template = "static",
  currentUser,
  draftPlace = null,
  shared,
}: PlaygroundProps) => {
  const bundlerUrl = useBundlerUrl({ isClosed: shared !== undefined });
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const startingFiles = useMemo(
    () => initialFiles ?? HTML_STARTER,
    [initialFiles],
  );
  const title = titleForTemplate[template] ?? "Studio";
  const isNew = useLook() === "new" || shared !== undefined;
  const sandpackTheme = sandpackThemeOf(resolvedTheme);

  if (!mounted) return null;

  const handIn = assignmentId ? (
    <SubmitAssignment currentUser={currentUser} assignmentId={assignmentId} />
  ) : null;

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
            <AutoOpenEntry
              startingFiles={startingFiles}
              template={template}
              opensAll={isNew && assignmentId !== undefined}
            />
            {isNew ? (
              <NewStudio
                template={template}
                assignmentId={assignmentId}
                studio={shared && studioOfShared(shared, startingFiles)}
                handIn={currentUser.role === "STUDENT" ? handIn : null}
              />
            ) : (
              <div className="bg-background fixed inset-0 z-[55] flex flex-col">
                <IDEShell
                  template={template}
                  topBar={
                    <IDEHeader
                      title={title}
                      rightSlot={
                        <>
                          <DraftStatus projectName={title} />
                          {handIn}
                        </>
                      }
                    />
                  }
                />
              </div>
            )}
          </IDEProvider>
        </SandpackProvider>
      )}
    </DraftProvider>
  );
};

function studioOfShared(
  { template, title, by }: NonNullable<PlaygroundProps["shared"]>,
  files: SandpackFiles,
): Studio {
  const given = Object.fromEntries(
    Object.entries(files).map(([path, file]) => [
      path,
      typeof file === "string" ? file : file.code,
    ]),
  );
  return {
    title: title ?? kindOf(template).name,
    isPractice: true,
    back: "/playgrounds",
    note: <SharedBy name={by} given={given} />,
    action: <CopyButton template={template} given={given} />,
    isResultFirst: true,
    isClosed: true,
  };
}

function NewStudio({
  template,
  assignmentId,
  studio: known,
  handIn,
}: Pick<PlaygroundProps, "assignmentId"> & {
  template: SandpackPredefinedTemplate;
  studio?: Studio;
  handIn: React.ReactNode;
}) {
  // The same answer the button for handing in waits for.
  const { data } = api.assignments.getAssignmentDetailsForSubmission.useQuery(
    { id: assignmentId ?? "" },
    { enabled: Boolean(assignmentId) },
  );
  const own: Studio = assignmentId
    ? {
        title: data?.assignment.title ?? "Assignment",
        isPractice: false,
        back: `/assignments/detail?id=${assignmentId}`,
        action: handIn,
      }
    : {
        title: kindOf(template).name,
        isPractice: true,
        back: "/playgrounds",
      };
  return (
    <StudioFrame>
      {data && <AssignmentFirst />}
      <IDEShell
        template={template}
        assignment={data?.assignment}
        studio={known ?? own}
      />
    </StudioFrame>
  );
}

function AutoOpenEntry({
  startingFiles,
  template,
  opensAll,
}: {
  startingFiles: SandpackFiles;
  template: SandpackPredefinedTemplate;
  opensAll: boolean;
}) {
  const { openFile, state } = useIDE();
  const { files } = useSandpack().sandpack;

  useEffect(() => {
    if (state.layout.type === "pane" && state.layout.tabs.length > 0) return;
    if (opensAll) {
      const all = filesToOpen(files);
      // The one opened last is in front.
      for (const path of [...all, ...all.slice(0, 1)]) openFile(path);
      return;
    }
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
