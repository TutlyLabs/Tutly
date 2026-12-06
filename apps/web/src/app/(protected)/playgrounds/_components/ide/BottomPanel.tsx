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
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import IconButton from "./IconButton";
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
    }
    if (state.bottomPanel.active === "problems") {
      setBottomActive("console");
    }
  }, [state.bottomPanel.active, hasTestFiles, setBottomActive]);

  const onClear = () => {
    if (state.bottomPanel.active === "console" && isStatic) {
      onClearStaticLogs();
    }
  };

  return (
    <div className="bg-background flex h-full min-h-0 flex-col">
      <div className="bg-muted/40 flex h-9 shrink-0 items-center justify-between gap-2 border-b pr-1 pl-1">
        <div className="flex h-full items-stretch">
          {tabs.map((t) => {
            const active = state.bottomPanel.active === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setBottomActive(t.id)}
                className={cn(
                  "focus-visible:ring-ring/50 relative inline-flex h-full cursor-pointer items-center gap-1.5 px-3 font-mono text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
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
        <div className="flex shrink-0 items-center gap-1">
          {!collapsed && state.bottomPanel.active === "console" && (
            <IconButton tooltip="Clear console" onClick={onClear}>
              <Trash2 className="h-3.5 w-3.5" />
            </IconButton>
          )}
          {!collapsed &&
            state.bottomPanel.active === "tests" &&
            hasTestFiles && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowTestDetails((v) => !v)}
                  className="text-muted-foreground hover:text-foreground h-7 px-2 text-xs"
                >
                  {showTestDetails ? "Hide details" : "Show details"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={runTests}
                  disabled={testStatus === "running"}
                  className="h-7 px-2 text-xs has-[>svg]:px-2"
                >
                  <Play
                    className={cn(
                      "size-3.5",
                      testStatus === "running" ? "text-info" : "text-success",
                    )}
                  />
                  {testStatus === "running" ? "Running…" : "Run tests"}
                </Button>
              </>
            )}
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
          <IconButton
            tooltip={collapsed ? "Expand panel" : "Collapse panel"}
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
      {hint && <div className="text-xs leading-relaxed">{hint}</div>}
    </div>
  );
}

function formatArg(arg: unknown): string {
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
            <code className="bg-muted rounded px-1 py-0.5 font-mono">
              console.log(...)
            </code>{" "}
            in your code.
          </>
        }
      />
    );
  }
  return (
    <div className="h-full overflow-auto p-2 font-mono text-xs leading-relaxed">
      {logs.map((log) => (
        <div
          key={log.id}
          className={cn(
            "border-border/50 flex gap-2 border-b px-1 py-1 whitespace-pre-wrap",
            log.type === "error" && "text-destructive",
            log.type === "warn" && "text-warning",
            log.type === "info" && "text-info",
          )}
        >
          <span className="w-10 shrink-0 opacity-60">{log.type}</span>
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
    <div className="h-full overflow-auto p-2 font-mono text-xs leading-relaxed">
      {logs.map((log, i) => (
        <div
          key={i}
          className={cn(
            "border-border/50 flex gap-2 border-b px-1 py-1 whitespace-pre-wrap",
            log.method === "error" && "text-destructive",
            log.method === "warn" && "text-warning",
            log.method === "info" && "text-info",
          )}
        >
          <span className="w-10 shrink-0 opacity-60">{log.method}</span>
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

function TestsPanel({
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
