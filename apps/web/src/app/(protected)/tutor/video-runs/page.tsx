"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn, dayjs, formatDurationSeconds } from "@tutly/utils";

import { api, type RouterOutputs } from "@/trpc/react";
import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";

type StatusFilter = "all" | "UPLOADING" | "PROCESSING" | "READY" | "FAILED";

interface StatusMeta {
  label: string;
  pill: string;
  variant: "info" | "warning" | "success" | "danger";
  Icon: React.ComponentType<{ className?: string }>;
}

const STATUS_META: Record<
  "UPLOADING" | "PROCESSING" | "READY" | "FAILED",
  StatusMeta
> = {
  UPLOADING: {
    label: "Uploading",
    pill: "bg-info/12 text-info",
    variant: "info",
    Icon: Upload,
  },
  PROCESSING: {
    label: "Processing",
    pill: "bg-warning/12 text-warning",
    variant: "warning",
    Icon: Sparkles,
  },
  READY: {
    label: "Ready",
    pill: "bg-success/12 text-success",
    variant: "success",
    Icon: CheckCircle2,
  },
  FAILED: {
    label: "Failed",
    pill: "bg-destructive/12 text-destructive",
    variant: "danger",
    Icon: XCircle,
  },
};

const FILTER_TABS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "PROCESSING", label: "Processing" },
  { value: "READY", label: "Ready" },
  { value: "FAILED", label: "Failed" },
  { value: "UPLOADING", label: "Uploading" },
];

export default function VideoRunsPage() {
  const { user, isPending } = useAuthSession();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");

  const runsQuery = api.videos.listRuns.useQuery(
    { status: filter, limit: 100 },
    {
      refetchInterval: (q) => {
        // Auto-refresh while there's anything live happening.
        const counts = q.state.data?.counts;
        if (!counts) return 5000;
        const hasLive =
          (counts.UPLOADING ?? 0) > 0 || (counts.PROCESSING ?? 0) > 0;
        return hasLive ? 3000 : 30_000;
      },
    },
  );

  const retry = api.videos.retry.useMutation({
    onSuccess: () => {
      toast.success("Re-queued for processing");
      void runsQuery.refetch();
    },
    onError: (e) => toast.error(e.message),
  });

  const counts = runsQuery.data?.counts ?? {
    UPLOADING: 0,
    PROCESSING: 0,
    READY: 0,
    FAILED: 0,
  };

  const filtered = useMemo(() => {
    const all = runsQuery.data?.runs ?? [];
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter((r) => {
      const cls = r.class[0];
      return (
        cls?.title?.toLowerCase().includes(q) ||
        cls?.course?.title?.toLowerCase().includes(q)
      );
    });
  }, [runsQuery.data, search]);

  if (isPending) return <PageLoader />;
  if (!user) return <Navigate to="/sign-in" />;
  if (
    user.role !== "INSTRUCTOR" &&
    user.role !== "ADMIN" &&
    user.role !== "SUPER_ADMIN"
  ) {
    return <Navigate to="/dashboard" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Video runs
            {(counts.PROCESSING > 0 || counts.UPLOADING > 0) && (
              <Badge variant="warning">
                <span
                  aria-hidden
                  className="bg-warning size-1.5 animate-pulse rounded-full"
                />
                Live
              </Badge>
            )}
          </span>
        }
        description="Status of every class video being transcoded. Auto-refreshes while jobs are live."
        actions={
          <>
            <CountChip
              label="Processing"
              value={counts.PROCESSING}
              tone="warning"
            />
            <CountChip label="Ready" value={counts.READY} tone="success" />
            <CountChip label="Failed" value={counts.FAILED} tone="danger" />
            {counts.UPLOADING > 0 && (
              <CountChip
                label="Uploading"
                value={counts.UPLOADING}
                tone="info"
              />
            )}
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-1 overflow-x-auto px-1 py-0.5">
          <div className="flex w-max items-center gap-2">
            {FILTER_TABS.map((tab) => (
              <Button
                key={tab.value}
                type="button"
                size="sm"
                variant={filter === tab.value ? "default" : "outline"}
                aria-pressed={filter === tab.value}
                onClick={() => setFilter(tab.value)}
                className="rounded-full"
              >
                {tab.label}
                {tab.value !== "all" &&
                  counts[tab.value as keyof typeof counts] > 0 && (
                    <span
                      className={cn(
                        "text-xs tabular-nums",
                        filter === tab.value
                          ? "text-primary-foreground/80"
                          : "text-muted-foreground",
                      )}
                    >
                      {counts[tab.value as keyof typeof counts]}
                    </span>
                  )}
              </Button>
            ))}
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
          />
          <Input
            aria-label="Search by class or course"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by class or course"
            className="pl-8"
          />
        </div>
      </div>

      <div className="bg-card divide-border divide-y overflow-hidden rounded-xl border shadow-xs">
        {runsQuery.isLoading ? (
          [0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-10 w-14 rounded-md" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-8 w-20" />
            </div>
          ))
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Video />}
            title="No runs match the current filter"
            description="Upload an HLS class video and you'll see it here while it's being transcoded."
          />
        ) : (
          filtered.map((run) => (
            <RunRow
              key={run.id}
              run={run}
              onRetry={() => retry.mutate({ videoId: run.id })}
              isRetrying={
                retry.isPending && retry.variables?.videoId === run.id
              }
            />
          ))
        )}
      </div>
    </div>
  );
}

function CountChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "warning" | "success" | "danger" | "info";
}) {
  return (
    <Badge variant={tone} className="tabular-nums">
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {value} {label}
    </Badge>
  );
}

type RunSummary = RouterOutputs["videos"]["listRuns"]["runs"][number];

function RunRow({
  run,
  onRetry,
  isRetrying,
}: {
  run: RunSummary;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const meta = STATUS_META[run.status];
  const cls = run.class[0];
  const showProgress =
    run.status === "PROCESSING" || run.status === "UPLOADING";

  return (
    <div className="hover:bg-muted/60 flex items-start gap-3 px-4 py-3 transition-colors sm:items-center sm:px-5">
      <div
        className={cn(
          "relative flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md sm:h-11 sm:w-16",
          meta.pill,
        )}
      >
        {run.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={run.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <meta.Icon
            className={cn("size-4", showProgress && "animate-pulse")}
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <p className="text-foreground truncate text-sm font-medium">
            {cls?.title ?? "Unlinked video"}
          </p>
          <Badge variant={meta.variant}>
            <meta.Icon />
            {meta.label}
          </Badge>
        </div>

        <div className="text-muted-foreground mt-1 flex flex-wrap items-center text-xs">
          {cls?.course?.title && (
            <>
              <span className="truncate">{cls.course.title}</span>
              <Dot />
            </>
          )}
          {run.status === "READY" && run.duration ? (
            <>
              <span className="font-mono">
                {formatDurationSeconds(run.duration)}
              </span>
              <Dot />
            </>
          ) : null}
          <span>
            {run.status === "READY" || run.status === "FAILED"
              ? `Finished ${dayjs(run.processEndedAt ?? run.updatedAt).fromNow()}`
              : run.processStartedAt
                ? `Started ${dayjs(run.processStartedAt).fromNow()}`
                : `Created ${dayjs(run.createdAt).fromNow()}`}
          </span>
        </div>

        {showProgress && (
          <div className="mt-2 max-w-md">
            <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
              <div
                className={cn(
                  "h-full transition-[width] duration-700 ease-out",
                  run.status === "PROCESSING" ? "bg-warning" : "bg-info",
                )}
                style={{ width: `${run.progress}%` }}
              />
            </div>
            <p className="text-muted-foreground mt-1 flex items-center justify-between gap-2 font-mono text-xs">
              <span>{run.progressStep ?? "Preparing…"}</span>
              <span className="tabular-nums">
                {run.progress}%
                {run.processStartedAt && (
                  <>
                    {" · "}
                    <ElapsedSince date={run.processStartedAt} />
                  </>
                )}
              </span>
            </p>
          </div>
        )}

        {run.status === "FAILED" && run.errorMessage && (
          <div className="bg-destructive/12 text-destructive mt-2 flex items-start gap-2 rounded-md p-2 text-xs">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span className="break-words">{run.errorMessage}</span>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 self-start sm:self-center">
        {(run.status === "FAILED" || run.status === "PROCESSING") && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={isRetrying}
            title={
              run.status === "FAILED" ? "Retry processing" : "Force re-enqueue"
            }
          >
            {isRetrying ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            <span className="hidden sm:inline">
              {run.status === "FAILED" ? "Retry" : "Re-run"}
            </span>
          </Button>
        )}
        {cls && cls.courseId && (
          <Link
            href={`/courses/class?id=${cls.courseId}&classId=${cls.id}`}
            title="Open class"
            aria-label="Open class"
            className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 inline-flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-[3px]"
          >
            <ExternalLink className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

function Dot() {
  return (
    <span aria-hidden className="text-muted-foreground/40 mx-2 select-none">
      ·
    </span>
  );
}

function ElapsedSince({ date }: { date: Date | string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const start =
    typeof date === "string" ? new Date(date).getTime() : date.getTime();
  return (
    <span className="inline-flex items-center gap-1">
      <Clock className="size-3" />
      {formatDurationSeconds(Math.max(0, Math.floor((now - start) / 1000)))}
    </span>
  );
}
