"use client";

import { useState, useEffect } from "react";
import { RefreshCw, Terminal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@tutly/ui/button";

export const GitTemplateSection = ({ assignment }: { assignment: any }) => {
  const [isCreating, setIsCreating] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [repoData, setRepoData] = useState<{
    repoUrl: string;
    expiresAt?: Date;
  } | null>(null);

  useEffect(() => {
    const loadExistingRepo = async () => {
      try {
        const response = await fetch(
          `/api/git/create?assignmentId=${assignment.id}&type=TEMPLATE`,
        );
        const data = await response.json();
        if (data.exists && data.repoUrl) {
          setRepoData({
            repoUrl: data.repoUrl,
            expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
          });
        }
      } catch (error) {
        console.error("Error loading existing repo:", error);
      }
    };
    loadExistingRepo();
  }, [assignment.id]);

  const createTemplateRepo = async () => {
    setIsCreating(true);
    try {
      const response = await fetch("/api/git/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "TEMPLATE",
          assignmentId: assignment.id,
        }),
      });

      const data = await response.json();
      if (data.success || data.repoUrl) {
        setRepoData({
          repoUrl: data.repoUrl,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
        });
        toast.success("Workspace initialized!");
      } else {
        toast.error(data.error || "Failed to initialize workspace");
      }
    } catch (error) {
      toast.error("Error initializing workspace");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2">
      {!repoData ? (
        <Button onClick={createTemplateRepo} disabled={isCreating}>
          {isCreating ? <RefreshCw className="animate-spin" /> : <Terminal />}
          Initialize workspace
        </Button>
      ) : (
        <div className="flex items-center gap-3">
          <Button
            onClick={async () => {
              setIsLaunching(true);
              try {
                const configResponse = await fetch(
                  `/api/config?assignmentId=${assignment.id}`,
                );

                if (configResponse.ok) {
                  const configData = await configResponse.json();
                  if (configData.success && configData.config) {
                    window.open(
                      `/vscode?config=${encodeURIComponent(configData.config)}`,
                      "_blank",
                    );
                    return;
                  }
                }

                throw new Error("Failed to get config");
              } catch (error) {
                console.error("Error launching playground:", error);
                toast.error("Failed to launch playground");
              } finally {
                setIsLaunching(false);
              }
            }}
            disabled={isLaunching}
          >
            {isLaunching ? (
              <RefreshCw className="animate-spin" />
            ) : (
              <Terminal />
            )}
            {isLaunching ? "Loading..." : "Launch playground"}
          </Button>
        </div>
      )}
    </div>
  );
};
