"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronRight,
  Lock,
  Eye,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Button } from "@tutly/ui/button";

import { api } from "@/trpc/react";

type Result = {
  testCaseId?: string;
  title: string;
  visibility?: "VISIBLE" | "HIDDEN";
  passed: boolean;
  durationMs?: number;
  error?: string;
  output?: string;
};

type Tab = "all" | "visible" | "hidden";

export function TestReportModal({
  submissionId,
  open,
  onOpenChange,
}: {
  submissionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [tab, setTab] = useState<Tab>("all");
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const query = api.testRuns.getForSubmission.useQuery(
    { submissionId: submissionId ?? "" },
    { enabled: open && Boolean(submissionId) },
  );

  const run = query.data?.[0];
  const summary = (run?.outputSummary ?? {}) as { results?: Result[] };
  const results = summary.results ?? [];

  const filtered = useMemo(() => {
    if (tab === "visible")
      return results.filter((r) => r.visibility !== "HIDDEN");
    if (tab === "hidden")
      return results.filter((r) => r.visibility === "HIDDEN");
    return results;
  }, [results, tab]);

  const counts = useMemo(() => {
    return {
      all: results.length,
      visible: results.filter((r) => r.visibility !== "HIDDEN").length,
      hidden: results.filter((r) => r.visibility === "HIDDEN").length,
    };
  }, [results]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Test report</DialogTitle>
          <DialogDescription>
            {run ? (
              <>
                <span className="text-foreground font-medium">
                  {run.status}
                </span>{" "}
                · {run.score}/{run.maxScore} · visible {run.visiblePassed}/
                {run.visibleTotal} · hidden {run.hiddenPassed}/{run.hiddenTotal}
                {run.errorMessage ? (
                  <span className="text-destructive">
                    {" "}
                    · {run.errorMessage}
                  </span>
                ) : null}
              </>
            ) : (
              "No test run yet for this submission."
            )}
          </DialogDescription>
        </DialogHeader>

        {results.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <TabButton active={tab === "all"} onClick={() => setTab("all")}>
              All ({counts.all})
            </TabButton>
            <TabButton
              active={tab === "visible"}
              onClick={() => setTab("visible")}
            >
              <Eye />
              Visible ({counts.visible})
            </TabButton>
            <TabButton
              active={tab === "hidden"}
              onClick={() => setTab("hidden")}
            >
              <Lock />
              Hidden ({counts.hidden})
            </TabButton>
          </div>
        )}

        <ul className="space-y-1 text-sm">
          {filtered.length === 0 && results.length === 0 && (
            <li className="text-muted-foreground py-8 text-center text-sm">
              No tests reported.
            </li>
          )}
          {filtered.map((result, idx) => (
            <li
              key={`${result.title}-${idx}`}
              className="bg-card overflow-hidden rounded-md border"
            >
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }))
                }
                className="hover:bg-muted/60 flex w-full items-center gap-2 px-3 py-2 text-left transition-colors"
              >
                {result.error || result.output ? (
                  expanded[idx] ? (
                    <ChevronDown className="text-muted-foreground size-4 shrink-0" />
                  ) : (
                    <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                  )
                ) : (
                  <span className="w-4" />
                )}
                {result.passed ? (
                  <CheckCircle2 className="text-success size-4 shrink-0" />
                ) : (
                  <XCircle className="text-destructive size-4 shrink-0" />
                )}
                <span className="flex-1 truncate">{result.title}</span>
                {result.visibility === "HIDDEN" && (
                  <Lock className="text-muted-foreground size-3.5 shrink-0" />
                )}
                {typeof result.durationMs === "number" && (
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {result.durationMs}ms
                  </span>
                )}
              </button>
              {expanded[idx] && (result.error || result.output) && (
                <pre className="bg-muted max-h-48 overflow-auto border-t px-3 py-2 font-mono text-xs whitespace-pre-wrap">
                  {result.error || result.output}
                </pre>
              )}
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "default" : "outline"}
      aria-pressed={active}
      onClick={onClick}
      className="rounded-full tabular-nums"
    >
      {children}
    </Button>
  );
}
