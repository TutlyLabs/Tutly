"use client";

import { useState } from "react";
import { isTRPCClientError } from "@trpc/client";
import { FiTerminal } from "react-icons/fi";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

export function useOpenWorkspace(assignmentId: string) {
  const [isOpening, setIsOpening] = useState(false);
  const startWorkspace = api.submissions.startWorkspace.useMutation();

  const openWorkspace = async () => {
    setIsOpening(true);
    try {
      const started = await startWorkspace.mutateAsync({
        assignmentId,
        provider: "LOCAL",
      });
      const query = new URLSearchParams({
        assignmentId,
      });
      if (started.workspaceToken) {
        query.set("workspaceToken", started.workspaceToken);
      }

      const response = await fetch(`/api/config?${query.toString()}`);
      const data = await response.json();
      if (!response.ok || !data.config) {
        toast.failed("open the editor", data.error);
        return;
      }

      window.open(
        `/vscode?config=${encodeURIComponent(data.config)}`,
        "_blank",
      );
    } catch (error) {
      // tRPC failures already toast via the global mutation handler.
      if (!isTRPCClientError(error)) toast.failed("open the workspace");
    } finally {
      setIsOpening(false);
    }
  };

  return { isOpening, openWorkspace };
}

export const WorkspaceSubmissionSection = ({
  assignment,
}: {
  assignment: any;
}) => {
  const { isOpening, openWorkspace } = useOpenWorkspace(assignment.id);

  return (
    <div className="border-border bg-card flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-foreground text-sm font-semibold">
          Workspace assignment
        </div>
        <div className="text-muted-foreground text-xs">
          Local or SSH execution, visible tests, previews, autosave, and final
          submission.
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            navigator.clipboard.writeText(
              `npx tutly assignment ${assignment.id}`,
            )
          }
        >
          Copy CLI setup
        </Button>
        <Button type="button" onClick={openWorkspace} disabled={isOpening}>
          <FiTerminal className="mr-2 h-4 w-4" />
          {isOpening ? "Opening..." : "Open VS Code"}
        </Button>
      </div>
    </div>
  );
};
