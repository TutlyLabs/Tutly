"use client";

import type { SandpackPredefinedTemplate } from "@codesandbox/sandpack-react";
import { useContext, useRef, useState } from "react";

import { lazy } from "@/lib/lazy";
import { Button } from "@tutly/ui/button";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import type { AssignmentTextProps } from "./AssignmentText";
import type { TouchEditorHandle } from "./TouchEditor";
import { TestsPanel } from "../ide/BottomPanel";
import { EditableScopeContext, isPathWritable } from "../ide/ideOptions";
import PreviewPane from "../ide/PreviewPane";
import { useFiles } from "../ide/useFiles";
import { FileRow } from "./FileRow";
import { Logs, useLines } from "./Logs";
import { SignRow } from "./SignRow";
import { type Studio, StudioBar } from "./StudioBar";
import { useVisible } from "./use-phone";

const lines = (
  <div role="status" aria-label="Loading" className="grid gap-3 py-2 pl-10">
    {[40, 62, 0, 30, 48].map((width, index) => (
      <Skeleton
        key={index}
        className="h-3.5 rounded"
        style={{ width: `${width}%` }}
      />
    ))}
  </div>
);
const TouchEditor = lazy(() => import("./TouchEditor"), lines);
const AssignmentText = lazy(() => import("./AssignmentText"), lines);

const isTest = (path: string) => /\.(test|spec)\.[tj]sx?$/.test(path);

type Part = "text" | "code" | "result";
const NAMES: Record<Part, string> = {
  text: "Exercise",
  code: "Code",
  result: "Result",
};

interface Props {
  studio: Studio;
  template?: SandpackPredefinedTemplate;
  assignment: AssignmentTextProps["assignment"] | null;
  restrictFiles: boolean;
  logs: { id: string; type: string; args: unknown[] }[];
  onLog: (entry: { type: string; args: unknown[] }) => void;
  onClearLogs: () => void;
}

/** One thing at a time, because a phone has room for one. */
export default function PhoneStudio({
  studio,
  template,
  assignment,
  restrictFiles,
  logs,
  onLog,
  onClearLogs,
}: Props) {
  const [chosen, setChosen] = useState<Part | null>(null);
  const start = studio.isResultFirst ? "result" : "code";
  const part = chosen ?? (assignment ? "text" : start);
  const { top, height, hasKeyboard } = useVisible();
  const parts: Part[] = [
    ...(assignment ? (["text"] as const) : []),
    "code",
    "result",
  ];
  const open = (name: Part) => {
    // The keyboard would stay and cover half of what was asked for.
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    setChosen(name);
  };
  const at = (name: Part) =>
    cn(
      "absolute inset-0 flex flex-col",
      // Still there, so that the result is ready and the code keeps its place.
      part !== name && "invisible",
    );
  return (
    <div
      className="bg-background text-foreground text-body fixed inset-x-0 z-45 flex flex-col overflow-hidden"
      style={{ top, height: height ?? "100dvh" }}
    >
      <div className="shrink-0 pt-[env(safe-area-inset-top)]">
        {/* While somebody writes, every line counts. */}
        {!hasKeyboard && <StudioBar studio={studio} />}
        <Switch parts={parts} value={part} onChange={open} />
      </div>
      <div className="relative min-h-0 flex-1">
        {assignment && (
          <div className={at("text")}>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-6">
              <AssignmentText assignment={assignment} />
            </div>
          </div>
        )}
        <div className={at("code")}>
          <Writing
            restrictFiles={restrictFiles}
            isPage={template === "static"}
          />
        </div>
        <div className={at("result")}>
          <Result
            isClosed={studio.isClosed}
            template={template}
            logs={logs}
            onLog={onLog}
            onClearLogs={onClearLogs}
          />
        </div>
      </div>
      {!hasKeyboard && (
        <footer
          className={cn(
            "shrink-0 px-4 pb-[env(safe-area-inset-bottom)]",
            studio.action &&
              "border-line border-t pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] *:h-11.5 *:w-full",
          )}
        >
          {studio.action}
        </footer>
      )}
    </div>
  );
}

function Switch({
  parts,
  value,
  onChange,
}: {
  parts: Part[];
  value: Part;
  onChange: (part: Part) => void;
}) {
  return (
    <div className="px-4 pt-0.5 pb-2.5">
      <div
        role="tablist"
        aria-label="Parts of the playground"
        className="bg-soft flex rounded-full p-0.75"
      >
        {parts.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={name === value}
            onClick={() => onChange(name)}
            className={cn(
              "text-muted-foreground text-small h-9 flex-1 cursor-pointer rounded-full font-medium",
              name === value &&
                "bg-raised text-foreground dark:bg-track shadow-[0_1px_2px_#00000014]",
            )}
          >
            {NAMES[name]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Where a page begins, for somebody who opens it. */
const FIRST = [
  "/index.html",
  "/styles.css",
  "/src/App.tsx",
  "/src/App.jsx",
  "/src/App.js",
  "/src/App.vue",
  "/App.tsx",
  "/App.jsx",
  "/App.js",
  "/App.svelte",
  "/index.js",
  "/index.ts",
];
/** Settings that hardly anybody opens on a phone. */
const LATER = /^\/(package\.json|tsconfig.*\.json|\.[^/]+|.*\.config\.[jt]s)$/;

function inOrder(paths: string[]): string[] {
  const rank = (path: string) => {
    const first = FIRST.indexOf(path);
    if (first >= 0) return first;
    return LATER.test(path) ? FIRST.length + 1 : FIRST.length;
  };
  return [...paths].sort((a, b) => rank(a) - rank(b));
}

function Writing({
  restrictFiles,
  isPage,
}: {
  restrictFiles: boolean;
  /** Without packages, so nobody needs the list of them. */
  isPage: boolean;
}) {
  const files = useFiles({ respectVisibleFiles: restrictFiles });
  const scope = useContext(EditableScopeContext);
  const editor = useRef<TouchEditorHandle>(null);
  const paths = inOrder(files.paths).filter(
    (path) => !(isPage && path === "/package.json"),
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const start = files.visibleFilesFromProps?.length ? files.activeFile : null;
  const path =
    [chosen, start].find((name) => name && paths.includes(name)) ?? paths[0];
  if (!path) return null;
  const file = files.files[path];
  const canWrite = isPathWritable(path, scope, file?.readOnly);
  return (
    <section aria-label="Your code" className="bg-panel flex h-full flex-col">
      <FileRow
        files={files}
        paths={paths}
        path={path}
        onOpen={setChosen}
        canChange={!restrictFiles}
        canWrite={canWrite}
      />
      <div className="min-h-0 flex-1">
        <TouchEditor
          ref={editor}
          path={path}
          value={file?.code ?? ""}
          readOnly={!canWrite}
          onChange={files.updateCode}
        />
      </div>
      {canWrite ? (
        <SignRow
          path={path}
          onSign={(sign) => editor.current?.insert(sign)}
          onUndo={() => editor.current?.undo()}
        />
      ) : (
        <p className="text-muted-foreground text-small px-4 py-3">
          This file belongs to the exercise and stays as it is.
        </p>
      )}
    </section>
  );
}

function Result({
  isClosed,
  template,
  logs,
  onLog,
  onClearLogs,
}: Pick<Props, "template" | "logs" | "onLog" | "onClearLogs"> & {
  isClosed?: boolean;
}) {
  const { files } = useFiles();
  const messages = useLines(logs);
  const [isOpen, setOpen] = useState(false);
  const [side, setSide] = useState<"page" | "tests">("page");
  const [runs, setRuns] = useState(0);
  const [isRunning, setRunning] = useState(false);
  const hasTests = Object.keys(files).some(isTest);
  const stop = () => queueMicrotask(() => setRunning(false));
  const isTests = hasTests && side === "tests";
  return (
    <>
      {hasTests && (
        <div className="flex shrink-0 items-center justify-between px-4 pb-2.5">
          <TabRow
            quiet
            label="Page and tests"
            value={side}
            onChange={setSide}
            tabs={[
              { name: "page", label: "Page" },
              { name: "tests", label: "Tests" },
            ]}
          />
          {isTests && (
            <Button
              variant="secondary"
              size="sm"
              disabled={isRunning}
              onClick={() => {
                setRunning(true);
                setRuns(runs + 1);
              }}
            >
              {isRunning ? "Running" : "Run"}
            </Button>
          )}
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <div className={cn("absolute inset-0", isTests && "invisible")}>
          <PreviewPane
            isBare
            isClosed={isClosed}
            template={template}
            onStaticLog={onLog}
            onClearStaticLogs={onClearLogs}
          />
        </div>
        {hasTests && (
          <div className={cn("absolute inset-0", !isTests && "invisible")}>
            <TestsPanel
              showDetails
              runRequest={runs}
              onComplete={stop}
              onRunUnavailable={stop}
            />
          </div>
        )}
      </div>
      {!isTests && (
        <Logs
          lines={messages}
          isOpen={isOpen}
          onToggle={() => setOpen(!isOpen)}
        />
      )}
    </>
  );
}
