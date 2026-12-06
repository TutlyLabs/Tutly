"use client";

import { useRef, useState, useEffect } from "react";
import { Button } from "@tutly/ui/button";
import { Play, Send, Save } from "lucide-react";
import { LocalPlaygroundSetupScreen } from "./local-playground-screen";
import { PageLayout } from "@/components/PageLayout";

interface VSCodeEditorProps {
  iframeSrc: string;
  assignmentId?: string;
  assignmentName?: string;
  courseName?: string;
  userName: string;
  userId: string;
  hasRunCommand?: boolean;
}

export default function VSCodeEditor({
  iframeSrc,
  assignmentId,
  assignmentName,
  courseName,
  userName,
  userId,
  hasRunCommand = false,
}: VSCodeEditorProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isVSCodeReady, setIsVSCodeReady] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [showSetup, setShowSetup] = useState(true);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "VSCODE_READY") {
        console.log("[VSCode Editor] Received VSCODE_READY event");
        setIsVSCodeReady(true);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const handleSetupComplete = () => {
    setShowSetup(false);
    setHasStarted(true);
  };

  const triggerCommand = (command: "run" | "submit" | "save") => {
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) return;
    iframe.contentWindow.postMessage({ type: "TRIGGER_COMMAND", command }, "*");
  };

  return (
    <PageLayout hideHeader hideCrisp hideSidebar forceClose className="p-0">
      <div
        style={{
          width: "100vw",
          height: "100vh",
          overflow: "hidden",
          margin: 0,
          padding: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {showSetup && (
          <LocalPlaygroundSetupScreen
            assignmentId={assignmentId}
            assignmentName={assignmentName}
            courseName={courseName}
            userName={userName}
            userId={userId}
            onComplete={handleSetupComplete}
          />
        )}

        <div className="bg-background text-foreground flex h-11 shrink-0 items-center justify-between gap-2 border-b px-2 select-none sm:px-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold">VS Code</span>
              <span className="text-muted-foreground hidden sm:inline">/</span>
              <span className="text-muted-foreground hidden sm:inline">
                Editor
              </span>
            </div>
            <div className="bg-border hidden h-4 w-px sm:block" />
            <div className="text-muted-foreground hidden items-center gap-1.5 text-xs sm:flex">
              <span className="bg-success size-1.5 rounded-full" />
              <span>Online</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {hasRunCommand && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => triggerCommand("run")}
                className="max-sm:h-10"
              >
                <Play className="text-success fill-current" />
                Run code
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => triggerCommand("save")}
              className="max-sm:h-10"
            >
              <Save />
              Save
            </Button>
            <Button
              size="sm"
              onClick={() => triggerCommand("submit")}
              className="max-sm:h-10"
            >
              <Send />
              Submit
            </Button>
          </div>
        </div>

        <div className="relative flex-1">
          <iframe
            ref={iframeRef}
            src={iframeSrc}
            style={{
              width: "100%",
              height: "100%",
              border: "none",
              opacity: hasStarted ? 1 : 0,
              transition: "opacity 0.3s ease-in-out",
            }}
            allow="clipboard-read; clipboard-write"
          />
        </div>
      </div>
    </PageLayout>
  );
}
