"use client";

import {
  type SandpackPredefinedTemplate,
  type SandpackProps,
  SandpackProvider,
} from "@codesandbox/sandpack-react";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useBundlerUrl } from "@/hooks/use-bundler-url";
import type { EditorFiles } from "@/lib/drafts/files";
import { useLook } from "@/lib/use-look";
import type { RouterOutputs } from "@/trpc/react";

import { DraftProvider } from "../../_components/drafts/DraftProvider";
import { isPathWritable } from "../../_components/ide/ideOptions";
import { sandpackThemeOf } from "../../_components/sandpack-theme";
import { kindOf } from "../../_components/start/kinds";
import { type Studio, StudioFrame } from "../../_components/studio/StudioBar";
import SubmitAssignment from "../../_components/SubmitAssignment";
import { editableFilesOf } from "./editableFiles";
import { InstructorModeProvider } from "./instructorMode";
import { SandboxEmbed } from "./SandboxEmbed";
import { SandboxHeader } from "./SandboxHeader";
import { TUTLY_CONFIG_PATH, buildTutlyConfigContent } from "./tutlyConfigFile";

/**
 * The attachment as served by `sandbox.getSandboxPageData`: the stored
 * `sandboxTemplate` column is replaced by the decoded Sandpack config.
 */
export type SandboxAssignment = Extract<
  RouterOutputs["sandbox"]["getSandboxPageData"],
  { allowed: true }
>["assignment"];

interface SandboxWrapperProps {
  template: string;
  templateName: string;
  canEditTemplate: boolean;
  isEditingTemplate: boolean;
  assignmentId?: string | null;
  assignment: SandboxAssignment;
  /** For practice, where one template can have several drafts. */
  draftName?: string;
  currentUser?: any;
}

export function SandboxWrapper({
  template,
  templateName,
  canEditTemplate,
  isEditingTemplate,
  assignmentId,
  assignment,
  draftName,
  currentUser,
}: SandboxWrapperProps) {
  const bundlerUrl = useBundlerUrl();
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isNew = useLook() === "new";
  const sandpackTheme = sandpackThemeOf(resolvedTheme);

  // Instructor editing template + free playground always see the explorer.
  // Students respect options.showFileExplorer in tutly.json (defaults to off).
  const templateOptions = (assignment?.sandboxTemplate as SandpackProps | null)
    ?.options as { showFileExplorer?: boolean } | undefined;
  const fileExplorer =
    (canEditTemplate && isEditingTemplate) ||
    !assignment ||
    templateOptions?.showFileExplorer === true;
  const config = {
    fileExplorer,
    closableTabs: !assignment,
    restrictFiles: !fileExplorer,
  };

  const baseTemplate: SandpackProps = useMemo(
    () => ({
      template: template as SandpackPredefinedTemplate,
      options: {
        closableTabs: config.closableTabs,
        readOnly: false,
        showTabs: true,
        showLineNumbers: true,
        showInlineErrors: true,
        wrapContent: true,
        showRefreshButton: true,
        showConsoleButton: true,
        showConsole: false,
        bundlerURL: bundlerUrl,
        editableFiles: [] as string[],
      } as any,
    }),
    [template, config.closableTabs, bundlerUrl],
  );

  const initialSavedTemplate =
    assignment?.sandboxTemplate as SandpackProps | null;

  const [currentConfig, setCurrentConfig] = useState<SandpackProps>(
    initialSavedTemplate || baseTemplate,
  );

  const handleConfigUpdate = (newConfig: SandpackProps) => {
    setCurrentConfig(newConfig);
  };

  // Inject /tutly.json so instructors edit template config as a file.
  const showInstructorConfig = canEditTemplate && isEditingTemplate;
  const filesForSandpack = useMemo(() => {
    const base = (currentConfig.files ?? {}) as Record<string, unknown>;
    if (!showInstructorConfig) return base;
    return {
      ...base,
      [TUTLY_CONFIG_PATH]: { code: buildTutlyConfigContent(currentConfig) },
    };
  }, [currentConfig, showInstructorConfig]);

  const sandpackProps: SandpackProps = {
    ...currentConfig,
    theme: sandpackTheme,
  };

  const editableFilesFromTemplate = (
    currentConfig.options as unknown as { editableFiles?: unknown }
  )?.editableFiles as string[] | undefined;

  const canWrite = useCallback(
    (path: string) =>
      isPathWritable(path, {
        allowList: editableFilesOf(assignment, editableFilesFromTemplate),
      }),
    [assignment, editableFilesFromTemplate],
  );
  const isStudent = currentUser?.role === "STUDENT";
  const ownWork = assignmentId && isStudent ? { assignmentId } : null;
  const draftPlace = assignmentId ? ownWork : { template, name: draftName };

  if (!mounted) return null;

  // Whoever edits a template needs the header with its own buttons.
  const studio: Studio | undefined =
    isNew && !canEditTemplate
      ? {
          title: assignment?.title ?? kindOf(template).name,
          isPractice: !assignment,
          back: assignmentId
            ? `/assignments/detail?id=${assignmentId}`
            : "/playgrounds",
          action: ownWork ? (
            <SubmitAssignment
              currentUser={currentUser}
              assignmentId={ownWork.assignmentId}
            />
          ) : undefined,
        }
      : undefined;
  const editor = (
    <SandboxEmbed
      assignment={assignment}
      isEditTemplate={canEditTemplate}
      template={template}
      config={config}
      editableFiles={editableFilesFromTemplate}
      studio={studio}
    />
  );

  return (
    <InstructorModeProvider value={showInstructorConfig}>
      <DraftProvider
        place={showInstructorConfig ? null : draftPlace}
        userId={currentUser?.id}
        starter={filesForSandpack as EditorFiles}
        canWrite={canWrite}
      >
        {(files) => (
          <SandpackProvider
            {...sandpackProps}
            files={files as SandpackProps["files"]}
            style={{
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: 0,
              width: "100%",
            }}
          >
            {studio ? (
              <StudioFrame>{editor}</StudioFrame>
            ) : (
              <>
                <SandboxHeader
                  assignmentId={assignmentId ?? null}
                  template={template}
                  templateName={templateName}
                  isEditTemplate={canEditTemplate}
                  isEditingTemplate={isEditingTemplate}
                  currentUser={currentUser}
                  savedTemplate={currentConfig}
                  onConfigUpdate={handleConfigUpdate}
                />
                <div className="min-h-0 w-full flex-1 overflow-hidden">
                  {editor}
                </div>
              </>
            )}
          </SandpackProvider>
        )}
      </DraftProvider>
    </InstructorModeProvider>
  );
}
