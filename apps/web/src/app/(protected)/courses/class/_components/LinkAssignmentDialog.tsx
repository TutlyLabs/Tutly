"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarDays,
  CheckCircle2,
  Globe,
  Sparkles,
  BookOpen,
  ExternalLink,
  Link2,
  FileCode2,
  Terminal,
  GitBranch,
  Code2,
  Search,
} from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { api } from "@/trpc/react";

const MODE_META: Record<
  string,
  {
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    bg: string;
    text: string;
    ring: string;
  }
> = {
  HTML_CSS_JS: {
    label: "HTML / CSS / JS",
    Icon: Globe,
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-border",
  },
  REACT: {
    label: "React",
    Icon: Sparkles,
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-border",
  },
  EXTERNAL_LINK: {
    label: "External link",
    Icon: ExternalLink,
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-border",
  },
  SANDBOX: {
    label: "Sandbox",
    Icon: FileCode2,
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-border",
  },
  WORKSPACE: {
    label: "Workspace",
    Icon: Terminal,
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-border",
  },
  GIT: {
    label: "Git",
    Icon: GitBranch,
    bg: "bg-primary/10",
    text: "text-primary",
    ring: "ring-border",
  },
};

function getModeMeta(mode?: string) {
  if (mode && mode in MODE_META) return MODE_META[mode]!;
  return {
    label: "Other",
    Icon: Code2,
    bg: "bg-muted",
    text: "text-muted-foreground",
    ring: "ring-border",
  };
}

interface LinkAssignmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  classId: string;
  onLinked?: () => void;
}

export default function LinkAssignmentDialog({
  open,
  onOpenChange,
  courseId,
  classId,
  onLinked,
}: LinkAssignmentDialogProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const utils = api.useUtils();
  const { data, isLoading } = api.attachments.getUnlinkedAssignments.useQuery(
    { courseId },
    { enabled: open },
  );

  const linkMutation = api.attachments.linkAssignmentToClass.useMutation({
    onSuccess: () => {
      toast.success("Assignment linked to this class");
      void utils.attachments.invalidate();
      router.refresh();
      onOpenChange(false);
      setSelectedId(null);
      onLinked?.();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to link assignment");
    },
  });

  const filtered = useMemo(() => {
    const list = data ?? [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter((a) =>
      [a.title, a.course?.title].some((s) =>
        (s ?? "").toLowerCase().includes(q),
      ),
    );
  }, [data, search]);

  const handleLink = () => {
    if (!selectedId) return;
    linkMutation.mutate({
      attachmentId: selectedId,
      classId,
      courseId,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Link an existing assignment</DialogTitle>
          <DialogDescription>
            Pick a pre-created assignment that isn&apos;t attached to a class
            yet.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assignments..."
            className="pl-9"
          />
        </div>

        <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
          {isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Link2 />}
              title="No unlinked assignments"
              description="Create an assignment without a class first, then link it here."
            />
          ) : (
            <ul className="divide-y">
              {filtered.map((a) => {
                const meta = getModeMeta(a.submissionMode);
                const Icon = meta.Icon;
                const isSelected = selectedId === a.id;
                const dueDate = a.dueDate ? new Date(a.dueDate) : null;
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "hover:bg-muted/60 flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors",
                        isSelected && "bg-primary/10 hover:bg-primary/10",
                      )}
                    >
                      <div
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-lg",
                          meta.bg,
                          meta.text,
                        )}
                        aria-hidden
                      >
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-foreground truncate text-sm font-medium">
                          {a.title}
                        </div>
                        <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                          <span>{meta.label}</span>
                          {a.course?.title && (
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="size-3.5" />
                              {a.course.title}
                            </span>
                          )}
                          {dueDate && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <CalendarDays className="size-3.5" />
                              {dueDate.toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="text-primary size-5 shrink-0" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={linkMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleLink}
            disabled={!selectedId || linkMutation.isPending}
          >
            {linkMutation.isPending ? "Linking..." : "Link to class"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
