"use client";

import {
  type SandpackPredefinedTemplate,
  useSandpack,
} from "@codesandbox/sandpack-react";
import { useEffect, useMemo } from "react";

import { AssignmentFirst } from "@/app/(protected)/playgrounds/_components/ide/AssignmentFirst";
import { filesToOpen } from "@/app/(protected)/playgrounds/_components/ide/filesToOpen";
import IDEShell from "@/app/(protected)/playgrounds/_components/ide/IDEShell";
import type { EditableScope } from "@/app/(protected)/playgrounds/_components/ide/ideOptions";
import {
  IDEProvider,
  useIDE,
} from "@/app/(protected)/playgrounds/_components/ide/ideStore";

import type { Studio } from "../../_components/studio/StudioBar";
import { editableFilesOf } from "./editableFiles";
import { useInstructorMode } from "./instructorMode";
import type { SandboxAssignment } from "./SandboxWrapper";

interface SandboxEmbedProps {
  assignment?: SandboxAssignment;
  isEditTemplate: boolean;
  template?: SandpackPredefinedTemplate | string;
  config: {
    fileExplorer: boolean;
    closableTabs: boolean;
    /** Hide the Files & Search activity items in the IDE sidebar. */
    restrictFiles?: boolean;
  };
  editableFiles?: string[];
  studio?: Studio;
}

export function SandboxEmbed({
  assignment,
  isEditTemplate,
  template,
  config,
  editableFiles,
  studio,
}: SandboxEmbedProps) {
  return (
    <IDEProvider>
      <SandboxEmbedInner
        assignment={assignment}
        isEditTemplate={isEditTemplate}
        template={template}
        config={config}
        editableFiles={editableFiles}
        studio={studio}
      />
    </IDEProvider>
  );
}

function SandboxEmbedInner({
  assignment,
  isEditTemplate,
  template,
  config,
  editableFiles,
  studio,
}: SandboxEmbedProps) {
  const editableScope = useMemo<EditableScope>(() => {
    if (!assignment || isEditTemplate) {
      return { projectName: assignment?.title ?? undefined };
    }
    return {
      allowList: editableFilesOf(assignment, editableFiles),
      templatePaths: null,
      projectName: assignment.title || "assignment",
    };
  }, [assignment, isEditTemplate, editableFiles]);

  const restrictFiles =
    config.restrictFiles ?? (Boolean(assignment) && !isEditTemplate);

  return (
    <>
      <AutoOpenInitial
        opensAll={studio !== undefined && Boolean(assignment)}
        allowList={editableScope.allowList}
      />
      {assignment && <AssignmentFirst />}

      <div className="bg-background relative h-full min-h-0 w-full overflow-hidden">
        <IDEShell
          template={template as SandpackPredefinedTemplate | undefined}
          closableTabs={config.closableTabs}
          editableScope={editableScope}
          projectName={assignment?.title ?? undefined}
          assignment={assignment ?? null}
          restrictFiles={restrictFiles}
          studio={studio}
        />
      </div>
    </>
  );
}

function AutoOpenInitial({
  opensAll,
  allowList,
}: {
  opensAll: boolean;
  allowList?: string[] | null;
}) {
  const { sandpack } = useSandpack();
  const { openFile, state } = useIDE();
  const instructorMode = useInstructorMode();
  useEffect(() => {
    if (state.layout.type === "pane" && state.layout.tabs.length > 0) return;

    // Instructor editing the template: open EVERY file (including hidden)
    // so they can see and toggle flags for each.
    if (instructorMode) {
      for (const path of Object.keys(sandpack.files)) openFile(path);
      if (sandpack.activeFile) openFile(sandpack.activeFile);
      return;
    }

    // Students / read-only viewers: open configured visibleFiles only.
    const visibleFromProps = sandpack.visibleFilesFromProps ?? [];
    const activeFromProps = sandpack.activeFile;

    if (visibleFromProps.length > 0) {
      for (const path of visibleFromProps) {
        if (sandpack.files[path] && !sandpack.files[path]?.hidden) {
          openFile(path);
        }
      }
      if (activeFromProps && sandpack.files[activeFromProps]) {
        openFile(activeFromProps);
      }
      return;
    }

    const all = opensAll
      ? filesToOpen(sandpack.files, (path) => allowList?.includes(path) ?? true)
      : [];
    if (all.length > 0) {
      // The one opened last is in front.
      for (const path of [...all, ...all.slice(0, 1)]) openFile(path);
      return;
    }

    // Fallback: heuristic pick of a single entrypoint.
    const visible = Object.entries(sandpack.files).filter(([, f]) => !f.hidden);
    const preferred = visible.find(([p]) =>
      [
        "/App.tsx",
        "/src/App.tsx",
        "/App.js",
        "/App.jsx",
        "/index.tsx",
        "/index.js",
        "/index.html",
      ].includes(p),
    );
    const pick = activeFromProps ?? preferred?.[0] ?? visible[0]?.[0];
    if (pick) openFile(pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
