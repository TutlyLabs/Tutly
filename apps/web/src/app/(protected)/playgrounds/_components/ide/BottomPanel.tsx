"use client";

import {
  SandpackTests,
  useSandpack,
  useSandpackConsole,
} from "@codesandbox/sandpack-react";
import {
  ChevronDown,
  ChevronUp,
  MoveHorizontal,
  Play,
  Terminal as TerminalIcon,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { cn } from "@tutly/utils";

import IconButton from "./IconButton";
import { PlainContext } from "./ideOptions";
import { useIDE } from "./ideStore";
import "./sandpack-overrides.css";

type LogEntry = { type: string; args: unknown[]; id: string };

type BottomPanelProps = {
  isStatic: boolean;
  staticLogs: LogEntry[];
  onClearStaticLogs: () => void;
};

type TabId = "console" | "problems" | "tests";

export default function BottomPanel({
  isStatic,
  staticLogs,
  onClearStaticLogs,
}: BottomPanelProps) {
  const { state, setBottomActive, toggleBottom, setBottomPosition } = useIDE();
  const collapsed = state.bottomPanel.collapsed;
  const position = state.bottomPanel.position;
  const isPlain = useContext(PlainContext);
  const { sandpack } = useSandpack();

  const hasTestFiles = useMemo(
    () =>
      Object.keys(sandpack.files).some((p) =>
        /.*\.(test|spec)\.[tj]sx?$/.test(p),
      ),
    [sandpack.files],
  );

  const [testStatus, setTestStatus] = useState<"idle" | "running" | "complete">(
    "idle",
  );
  const [showTestDetails, setShowTestDetails] = useState(false);
  const [runRequest, setRunRequest] = useState(0);

  const runTests = useCallback(() => {
    setTestStatus("running");
    setRunRequest((request) => request + 1);
  }, []);

  const handleTestsComplete = useCallback(() => {
    queueMicrotask(() => setTestStatus("complete"));
  }, []);

  const handleTestRunUnavailable = useCallback(() => {
    setTestStatus("idle");
  }, []);

  const tabs = useMemo(() => {
    const list: { id: TabId; label: string }[] = [
      { id: "console", label: "Console" },
    ];
    if (hasTestFiles) list.push({ id: "tests", label: "Tests" });
    return list;
  }, [hasTestFiles]);

  useEffect(() => {
    if (state.bottomPanel.active === "tests" && !hasTestFiles) {
      setBottomActive("console");
      // Choosing it opens it, and there is nothing in it yet.
      if (isPlain) toggleBottom();
    }
    if (state.bottomPanel.active === "problems") {
      setBottomActive("console");
    }
  }, [
    state.bottomPanel.active,
    hasTestFiles,
    isPlain,
    setBottomActive,
    toggleBottom,
  ]);

  const onClear = () => {
    if (state.bottomPanel.active === "console" && isStatic) {
      onClearStaticLogs();
    }
  };

  return (
    <div className="bg-background flex h-full min-h-0 flex-col">
      <div className="bg-muted/40 flex h-9 shrink-0 items-center justify-between border-b pr-2 pl-1">
        <div className="flex h-full items-stretch">
          {tabs.map((t) => {
            const active = state.bottomPanel.active === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setBottomActive(t.id)}
                className={cn(
                  "look:text-small look:font-medium look:tracking-normal look:normal-case relative inline-flex h-full cursor-pointer items-center gap-1.5 px-3 text-[11px] font-semibold tracking-wider uppercase transition-colors",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{t.label}</span>
                {active && (
                  <span className="bg-primary pointer-events-none absolute inset-x-2 -bottom-px h-[2px] rounded-full" />
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {!collapsed && state.bottomPanel.active === "console" && (
            <IconButton tooltip="Clear console" onClick={onClear}>
              <Trash2 className="h-3.5 w-3.5" />
            </IconButton>
          )}
          {!collapsed &&
            state.bottomPanel.active === "tests" &&
            hasTestFiles && (
              <>
                <button
                  type="button"
                  onClick={() => setShowTestDetails((v) => !v)}
                  className="text-muted-foreground hover:text-foreground hover:bg-accent inline-flex h-6 cursor-pointer items-center rounded-md border px-2 text-[11px] font-medium transition-colors"
                >
                  {showTestDetails ? "Hide Details" : "Show Details"}
                </button>
                <button
                  type="button"
                  onClick={runTests}
                  disabled={testStatus === "running"}
                  className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md bg-emerald-600 px-2 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
                >
                  <Play className="h-3 w-3" />
                  {testStatus === "running" ? "Running…" : "Run Tests"}
                </button>
              </>
            )}
          {!isPlain && (
            <IconButton
              tooltip={
                position === "preview"
                  ? "Move below editor"
                  : "Move below preview"
              }
              onClick={() =>
                setBottomPosition(position === "preview" ? "editor" : "preview")
              }
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
            </IconButton>
          )}
          <IconButton
            tooltip={
              isPlain
                ? collapsed
                  ? "Open the console"
                  : "Close the console"
                : collapsed
                  ? "Expand Panel"
                  : "Collapse Panel"
            }
            shortcut="⌘J"
            onClick={toggleBottom}
          >
            {collapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </IconButton>
        </div>
      </div>

      {!collapsed && (
        <div className="min-h-0 flex-1 overflow-hidden">
          {state.bottomPanel.active === "console" &&
            (isStatic ? (
              <StaticConsoleView logs={staticLogs} />
            ) : (
              <BundledConsole />
            ))}
          {state.bottomPanel.active === "tests" && hasTestFiles && (
            <TestsPanel
              showDetails={showTestDetails}
              runRequest={runRequest}
              onComplete={handleTestsComplete}
              onRunUnavailable={handleTestRunUnavailable}
            />
          )}
        </div>
      )}
    </div>
  );
}

function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: ReactNode;
  title: string;
  hint?: ReactNode;
}) {
  return (
    <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
      <div className="bg-muted/40 grid h-9 w-9 place-items-center rounded-md border">
        {icon}
      </div>
      <div className="text-foreground/80 text-sm font-medium">{title}</div>
      {hint && <div className="text-[11px] leading-relaxed">{hint}</div>}
    </div>
  );
}

export function formatArg(arg: unknown): string {
  if (arg === null) return "null";
  if (arg === undefined) return "undefined";
  if (typeof arg === "string") return arg;
  if (typeof arg === "number" || typeof arg === "boolean") return String(arg);
  try {
    return JSON.stringify(arg, null, 2);
  } catch {
    return "[Circular]";
  }
}

function StaticConsoleView({ logs }: { logs: LogEntry[] }) {
  if (logs.length === 0) {
    return (
      <EmptyState
        icon={<TerminalIcon className="h-4 w-4" />}
        title="No console output yet"
        hint={
          <>
            Try{" "}
            <code className="bg-muted rounded px-1 py-0.5">
              console.log(...)
            </code>{" "}
            in your code.
          </>
        }
      />
    );
  }
  return (
    <div className="h-full overflow-auto p-2 font-mono text-[12px] leading-relaxed">
      {logs.map((log) => (
        <div
          key={log.id}
          className={cn(
            "border-border/50 flex gap-2 border-b px-1 py-1 whitespace-pre-wrap",
            log.type === "error" && "text-red-500",
            log.type === "warn" && "text-amber-500",
            log.type === "info" && "text-sky-500",
          )}
        >
          <span className="look:hidden shrink-0 text-[10px] tracking-wider uppercase opacity-50">
            {log.type}
          </span>
          <span className="flex-1 break-words">
            {log.args.map((a, i) => (
              <span key={i}>
                {formatArg(a)}
                {i < log.args.length - 1 ? " " : ""}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

function BundledConsole() {
  const { logs } = useSandpackConsole({ resetOnPreviewRestart: true });
  if (logs.length === 0) {
    return (
      <EmptyState
        icon={<TerminalIcon className="h-4 w-4" />}
        title="No console output yet"
        hint="Run your code to see logs here."
      />
    );
  }
  return (
    <div className="h-full overflow-auto p-2 font-mono text-[12px] leading-relaxed">
      {logs.map((log, i) => (
        <div
          key={i}
          className={cn(
            "border-border/50 flex gap-2 border-b px-1 py-1 whitespace-pre-wrap",
            log.method === "error" && "text-red-500",
            log.method === "warn" && "text-amber-500",
            log.method === "info" && "text-sky-500",
          )}
        >
          <span className="look:hidden shrink-0 text-[10px] tracking-wider uppercase opacity-50">
            {log.method}
          </span>
          <span className="flex-1 break-words">
            {Array.isArray(log.data)
              ? log.data.map((a, k) => (
                  <span key={k}>
                    {formatArg(a)}
                    {k < (log.data?.length ?? 0) - 1 ? " " : ""}
                  </span>
                ))
              : formatArg(log.data)}
          </span>
        </div>
      ))}
    </div>
  );
}

// Sandpack drops the `title="Run tests"` on its run control, so match the
// classes it does emit (title kept in case a future version forwards it).
const SANDPACK_RUN_BUTTON_SELECTOR =
  '.sp-tests > div > button[title="Run tests"], .sp-tests > div > button.sp-button.sp-icon-standalone';

// Cold bundler boots take a while before the run control mounts.
const RUN_BUTTON_WAIT_MS = 20000;

export function TestsPanel({
  showDetails,
  runRequest,
  onComplete,
  onRunUnavailable,
}: {
  showDetails: boolean;
  runRequest: number;
  onComplete: () => void;
  onRunUnavailable: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (runRequest === 0) return;

    let didRun = false;

    const runFromSandpackClient = () => {
      const runButton = rootRef.current?.querySelector<HTMLButtonElement>(
        SANDPACK_RUN_BUTTON_SELECTOR,
      );
      if (!runButton || runButton.disabled) return false;

      didRun = true;
      runButton.click();
      return true;
    };

    if (runFromSandpackClient()) return;

    const root = rootRef.current;
    if (!root) {
      onRunUnavailable();
      return;
    }

    const observer = new MutationObserver(() => {
      if (runFromSandpackClient()) observer.disconnect();
    });

    observer.observe(root, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ["disabled"],
    });

    const timeoutId = window.setTimeout(() => {
      observer.disconnect();
      if (!didRun) onRunUnavailable();
    }, RUN_BUTTON_WAIT_MS);

    return () => {
      observer.disconnect();
      window.clearTimeout(timeoutId);
    };
  }, [onRunUnavailable, runRequest]);

  return (
    <div ref={rootRef} className="h-full">
      <SandpackTests
        verbose
        watchMode={false}
        showVerboseButton={false}
        showWatchButton={false}
        onComplete={onComplete}
        style={{ height: "100%", width: "100%", overflow: "auto" }}
        className={cn(
          "tutly-tests-panel",
          showDetails ? "show-test-details" : "hide-test-details",
        )}
      />
    </div>
  );
}

export { EmptyState };
