"use client";

import { useState, useEffect } from "react";
import {
  Check,
  Loader2,
  Terminal,
  Play,
  AlertCircle,
  Copy,
  CheckCircle2,
  Chrome,
  Wifi,
  WifiOff,
  FolderOpen,
  ArrowRight,
  Command,
  RefreshCw,
  Download,
} from "lucide-react";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";
import { toast } from "sonner";
import { PlaygroundHelpDialog } from "./playground-help-dialog";

interface PlaygroundSetupScreenProps {
  assignmentId?: string;
  assignmentName?: string;
  courseName?: string;
  userName: string;
  userId: string;
  onComplete: () => void;
}

type PreflightStatus = "checking" | "success" | "error";

const CommandDisplay = ({ command }: { command: string }) => {
  const parts = command.split(" ");

  return (
    <div className="truncate font-mono text-sm" title={command}>
      {parts.map((part, i) => {
        let colorClass = "text-foreground";

        if (["npx", "git", "cd", "npm", "install"].includes(part)) {
          colorClass = "text-primary font-semibold";
        } else if (part === "tutly") {
          colorClass = "text-primary";
        } else if (["assignment", "playground", "clone"].includes(part)) {
          colorClass = "text-info";
        } else if (part.startsWith("-")) {
          colorClass = "text-warning";
        } else {
          colorClass = "text-foreground";
        }

        return (
          <span key={i} className={colorClass}>
            {part}
            {i < parts.length - 1 ? " " : ""}
          </span>
        );
      })}
    </div>
  );
};

const CommandStep = ({
  index,
  command,
  label,
  copied,
  onCopy,
}: {
  index: number;
  command: string;
  label: string;
  copied: boolean;
  onCopy: () => void;
}) => (
  <div className="bg-muted/40 flex items-center gap-3 rounded-lg border py-2 pr-2 pl-3">
    <div className="bg-muted text-muted-foreground grid size-6 shrink-0 place-items-center rounded-md text-xs font-medium tabular-nums">
      {index}
    </div>
    <div className="min-w-0 flex-1">
      <CommandDisplay command={command} />
      <div className="text-muted-foreground mt-0.5 text-xs">{label}</div>
    </div>
    <Button
      size="icon"
      variant="ghost"
      onClick={onCopy}
      aria-label={`Copy command: ${command}`}
      className="text-muted-foreground hover:text-foreground shrink-0"
    >
      {copied ? <CheckCircle2 className="text-success" /> : <Copy />}
    </Button>
  </div>
);

export function LocalPlaygroundSetupScreen({
  assignmentId,
  assignmentName,
  courseName,
  userName,
  userId,
  onComplete,
}: PlaygroundSetupScreenProps) {
  const [preflightStatus, setPreflightStatus] =
    useState<PreflightStatus>("checking");
  const [isConnected, setIsConnected] = useState(false);
  const [connectedDirectory, setConnectedDirectory] = useState<string | null>(
    null,
  );
  const [browserSupported, setBrowserSupported] = useState(true);
  const [copiedSteps, setCopiedSteps] = useState<Set<number>>(new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState<{
    current: string;
    latest: string;
  } | null>(null);

  const [latestCliVersion, setLatestCliVersion] = useState<string | null>(null);

  useEffect(() => {
    runPreflightChecks();

    fetch("/api/cli/latest-version")
      .then((res) => res.json())
      .then((data) => {
        if (data.version) {
          setLatestCliVersion(data.version);
        }
      })
      .catch((err) =>
        console.error("Failed to fetch latest CLI version:", err),
      );
  }, [assignmentId]);

  useEffect(() => {
    if (isConnected) {
      return;
    }

    const interval = setInterval(runPreflightChecks, 2000);
    return () => clearInterval(interval);
  }, [isConnected]);

  const isVersionOutdated = (current: string, latest: string) => {
    try {
      const v1 = current.split(".").map(Number);
      const v2 = latest.split(".").map(Number);
      for (let i = 0; i < 3; i++) {
        const num1 = v1[i] || 0;
        const num2 = v2[i] || 0;
        if (num1 < num2) return true;
        if (num1 > num2) return false;
      }
      return false;
    } catch (e) {
      return false;
    }
  };

  const runPreflightChecks = async () => {
    // Check browser only once
    if (browserSupported) {
      const userAgent = navigator.userAgent.toLowerCase();
      const isBrave = !!(navigator as any).brave;
      const isSafari = /^((?!chrome|android).)*safari/i.test(userAgent);
      if (isBrave || isSafari) setBrowserSupported(false);
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1000);

      const response = await fetch("http://localhost:4242/api/health", {
        headers: { "x-api-key": "tutly-dev-key" },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();

        // 1. Check Version
        if (data.version) {
          try {
            const latestRes = await fetch("/api/cli/latest-version");
            if (latestRes.ok) {
              const latestData = await latestRes.json();
              if (
                latestData.version &&
                isVersionOutdated(data.version, latestData.version)
              ) {
                setUpdateAvailable({
                  current: data.version,
                  latest: latestData.version,
                });
                setErrorMessage(
                  `CLI update required. v${latestData.version} is available.`,
                );
                setIsConnected(false);
                setPreflightStatus("error");
                return;
              }
            }
          } catch (e) {
            // Ignore version check failure if offline or API error
            console.error("Failed to check latest version:", e);
          }
        }

        // 2. Verify .tutly/workspace.json if assignmentId is present
        if (assignmentId) {
          try {
            const metadataRes = await fetch(
              "http://localhost:4242/api/files/.tutly/workspace.json",
              {
                headers: { "x-api-key": "tutly-dev-key" },
                signal: controller.signal,
              },
            );

            if (!metadataRes.ok) {
              setErrorMessage(
                "Missing .tutly/workspace.json file. Are you in the correct directory?",
              );
              setIsConnected(false);
              setPreflightStatus("error");
              return;
            }

            const metadataFile = await metadataRes.json();
            if (metadataFile.type !== "file" || !metadataFile.content) {
              setErrorMessage("Invalid .tutly/workspace.json file format.");
              setIsConnected(false);
              setPreflightStatus("error");
              return;
            }

            const metadata = JSON.parse(metadataFile.content);
            if (metadata.assignmentId !== assignmentId) {
              setErrorMessage(
                `Incorrect assignment. Expected ${assignmentId}, found ${metadata.assignmentId}`,
              );
              setIsConnected(false);
              setPreflightStatus("error");
              return;
            }

            if (metadata.userId && metadata.userId !== userId) {
              setErrorMessage(
                "User mismatch. This folder belongs to another user. Please delete it and re-clone.",
              );
              setIsConnected(false);
              setPreflightStatus("error");
              return;
            }
          } catch (e) {
            console.error("Failed to verify assignment metadata:", e);
            setErrorMessage("Failed to verify assignment metadata.");
            setIsConnected(false);
            setPreflightStatus("error");
            return;
          }
        }

        setConnectedDirectory(data.directory);
        setIsConnected(true);
        setPreflightStatus("success");
        setErrorMessage(null);
        setUpdateAvailable(null);
      } else {
        setIsConnected(false);
        setPreflightStatus("error");
      }
    } catch (error) {
      setIsConnected(false);
      setPreflightStatus("error");
    }
  };

  const handleCopy = (text: string, stepIndex: number) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard!");
    setCopiedSteps(new Set(copiedSteps).add(stepIndex));
    setTimeout(() => {
      setCopiedSteps((prev) => {
        const next = new Set(prev);
        next.delete(stepIndex);
        return next;
      });
    }, 2000);
  };

  const setupCommands = assignmentId
    ? [
        {
          command: `npx tutly assignment ${assignmentId}`,
          label: "Download Assignment",
        },
        {
          command: `npx tutly playground --directory ${assignmentId}`,
          label: "Start Server",
        },
        {
          command: `npx tutly doctor --dir ${assignmentId}`,
          label: "Check Setup",
        },
      ]
    : [
        {
          command: "cd /path/to/project",
          label: "Navigate to Project",
        },
        {
          command: "npx tutly playground",
          label: "Start Server",
        },
      ];

  return (
    <div className="bg-background text-foreground absolute inset-0 z-50 flex flex-col overflow-y-auto">
      <div className="m-auto grid w-full max-w-5xl grid-cols-1 items-center gap-6 p-4 sm:p-6 lg:grid-cols-2 lg:gap-10">
        <div className="space-y-6">
          <div className="space-y-3">
            <Badge variant="muted">
              <Terminal />
              Local environment
            </Badge>

            <h1 className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl">
              <span className="text-muted-foreground mb-1 block text-base font-medium">
                Hi {userName},
              </span>
              Let&apos;s get you ready to code.
            </h1>

            <p className="text-muted-foreground max-w-md text-sm leading-relaxed">
              {isConnected
                ? "Your local playground is connected and ready. You can start coding immediately."
                : "Connect your local machine to start working on this assignment in a powerful isolated environment."}
            </p>
          </div>

          {assignmentName && (
            <div className="bg-card flex items-center gap-3 rounded-xl border p-4 shadow-xs">
              <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                <Terminal className="size-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant="info">Active assignment</Badge>
                  <span className="text-muted-foreground truncate text-xs font-medium">
                    {courseName}
                  </span>
                </div>
                <h3 className="text-foreground truncate text-base font-semibold">
                  {assignmentName}
                </h3>
                <div className="text-muted-foreground mt-1 flex items-center gap-2 font-mono text-xs">
                  <span className="bg-success size-1.5 rounded-full" />
                  Workspace ready
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-6">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-lg transition-colors",
                  isConnected
                    ? "bg-success/12 text-success"
                    : errorMessage
                      ? "bg-destructive/12 text-destructive"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {isConnected ? (
                  <Wifi className="size-5" />
                ) : errorMessage ? (
                  <AlertCircle className="size-5" />
                ) : (
                  <WifiOff className="size-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <div
                    className={cn(
                      "text-base font-semibold",
                      errorMessage ? "text-destructive" : "text-foreground",
                    )}
                  >
                    {isConnected
                      ? "System connected"
                      : updateAvailable
                        ? "Update required"
                        : errorMessage
                          ? "Connection error"
                          : "Waiting for connection"}
                  </div>
                  <PlaygroundHelpDialog />
                </div>
                <div className="text-muted-foreground flex items-start gap-2 text-xs">
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      isConnected
                        ? "bg-success"
                        : errorMessage
                          ? "bg-destructive"
                          : "bg-warning",
                    )}
                  />
                  <span className={cn(isConnected && "font-mono")}>
                    {isConnected
                      ? "localhost:4242"
                      : errorMessage || "Checking status..."}
                  </span>
                </div>
              </div>
            </div>

            {!isConnected && !errorMessage && (
              <Loader2 className="text-muted-foreground size-4 shrink-0 animate-spin" />
            )}
          </div>

          {isConnected ? (
            <div className="space-y-4">
              <div className="bg-success/12 flex items-start gap-3 rounded-lg p-4">
                <FolderOpen className="text-success mt-0.5 size-5 shrink-0" />
                <div className="min-w-0 space-y-1">
                  <div className="text-success text-sm font-medium">
                    Connected directory
                  </div>
                  <div
                    className="text-foreground truncate font-mono text-sm"
                    title={connectedDirectory || ""}
                  >
                    {connectedDirectory || "Unknown directory"}
                  </div>
                </div>
              </div>

              <Button onClick={onComplete} size="lg" className="w-full">
                Start coding
                <ArrowRight />
              </Button>
            </div>
          ) : updateAvailable ? (
            <div className="space-y-4">
              <div className="bg-warning/12 flex items-start gap-3 rounded-lg p-4">
                <Download className="text-warning mt-0.5 size-5 shrink-0" />
                <div className="min-w-0 space-y-1">
                  <div className="text-warning text-sm font-medium">
                    Update required
                  </div>
                  <div className="text-foreground text-sm">
                    Your CLI version (v{updateAvailable.current}) is outdated.
                    Please update to v{updateAvailable.latest} to continue.
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <CommandStep
                  index={1}
                  command="npm install -g tutly@latest"
                  label="Update CLI"
                  copied={copiedSteps.has(0)}
                  onCopy={() => handleCopy("npm install -g tutly@latest", 0)}
                />
                <CommandStep
                  index={2}
                  command="npx tutly playground"
                  label="Restart server"
                  copied={copiedSteps.has(1)}
                  onCopy={() => handleCopy("npx tutly playground", 1)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {!browserSupported && (
                <div className="bg-warning/12 flex gap-3 rounded-lg p-3 text-sm">
                  <Chrome className="text-warning size-5 shrink-0" />
                  <div className="text-foreground">
                    <span className="text-warning font-semibold">
                      Browser notice:
                    </span>{" "}
                    Chrome/Chromium recommended. Safari/Brave may require{" "}
                    <a
                      href="https://github.com/FiloSottile/mkcert"
                      target="_blank"
                      className="text-primary font-medium underline-offset-4 hover:underline"
                    >
                      mkcert
                    </a>{" "}
                    setup.
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    Run in your terminal:
                  </span>
                  <span className="text-muted-foreground font-mono text-xs">
                    {latestCliVersion ? `v${latestCliVersion}` : "Latest"}
                  </span>
                </div>

                <div className="space-y-2">
                  {setupCommands.map((step, idx) => (
                    <CommandStep
                      key={idx}
                      index={idx + 1}
                      command={step.command}
                      label={step.label}
                      copied={copiedSteps.has(idx)}
                      onCopy={() => handleCopy(step.command, idx)}
                    />
                  ))}
                </div>
              </div>

              <p className="text-muted-foreground text-center text-xs">
                Waiting for local server on port 4242...
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="text-muted-foreground flex shrink-0 items-center justify-center gap-2 pb-4 text-xs">
        <span>Powered by Tutly</span>
        <span className="bg-border size-1 rounded-full" />
        <span>Secure environment</span>
      </div>
    </div>
  );
}
