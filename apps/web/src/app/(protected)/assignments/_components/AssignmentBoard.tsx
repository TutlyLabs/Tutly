"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@tutly/ui/card";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";
import { PageHeader } from "@tutly/ui/page-header";
import { ScrollArea } from "@tutly/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  CheckCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Eye,
  ExternalLink,
  FileCode2,
  GitBranch,
  Globe,
  Layers,
  Plus,
  Sparkles,
  Terminal,
  Trophy,
  XCircle,
} from "lucide-react";
import NoDataFound from "@/components/NoDataFound";
import NewAttachmentPage from "@/app/(protected)/courses/class/_components/NewAssignments";
import { cn } from "@tutly/utils";
import { useAuthSession } from "@/components/auth/ProtectedShell";

const FILTER_VALUES = new Set([
  "all",
  "reviewed",
  "unreviewed",
  "submitted",
  "not-submitted",
]);

const ALL_COURSES_VALUE = "__all__";

type SubmissionMode =
  | "HTML_CSS_JS"
  | "REACT"
  | "EXTERNAL_LINK"
  | "SANDBOX"
  | "WORKSPACE"
  | "GIT";

const MODE_META: Record<
  SubmissionMode,
  {
    label: string;
    short: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  HTML_CSS_JS: { label: "HTML / CSS / JS", short: "HTML/CSS", Icon: Globe },
  REACT: { label: "React", short: "React", Icon: Sparkles },
  EXTERNAL_LINK: { label: "External link", short: "Link", Icon: ExternalLink },
  SANDBOX: { label: "Sandbox", short: "Sandbox", Icon: FileCode2 },
  WORKSPACE: { label: "Workspace", short: "Workspace", Icon: Terminal },
  GIT: { label: "Git", short: "Git", Icon: GitBranch },
};

function getModeMeta(mode?: string) {
  if (mode && mode in MODE_META) return MODE_META[mode as SubmissionMode];
  return { label: "Assignment", short: "Other", Icon: Code2 };
}

function isFinalReviewStatus(status?: string) {
  return status === "REVIEWED" || status === "AUTO_SCORED";
}

function Dot() {
  return (
    <span aria-hidden className="text-muted-foreground/40 mx-2 select-none">
      ·
    </span>
  );
}

export default function AssignmentBoard({ courses, assignments, userId }: any) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useAuthSession();
  const isInstructor = user?.role === "INSTRUCTOR";
  const isStaff = user && user.role !== "STUDENT";
  const [createOpen, setCreateOpen] = useState(false);

  const courseParam = searchParams.get("course");
  const filterParam = searchParams.get("filter");

  const initialCourse =
    courseParam &&
    (courseParam === ALL_COURSES_VALUE ||
      courses?.some((c: any) => c.id === courseParam))
      ? courseParam
      : ALL_COURSES_VALUE;
  const initialFilter =
    filterParam && FILTER_VALUES.has(filterParam) ? filterParam : "all";

  const [currentCourse, setCurrentCourse] = useState<string>(initialCourse);
  const [filterOption, setFilterOption] = useState<string>(initialFilter);

  useEffect(() => {
    if (
      courseParam &&
      (courseParam === ALL_COURSES_VALUE ||
        courses?.some((c: any) => c.id === courseParam))
    ) {
      setCurrentCourse(courseParam);
    }
  }, [courseParam, courses]);

  useEffect(() => {
    if (filterParam && FILTER_VALUES.has(filterParam)) {
      setFilterOption(filterParam);
    }
  }, [filterParam]);

  const filterOptions = [
    { value: "all", label: "All", icon: Eye },
    { value: "submitted", label: "Submitted", icon: CheckCircle2 },
    { value: "reviewed", label: "Reviewed", icon: CheckCircle },
    { value: "unreviewed", label: "Unreviewed", icon: Clock },
    { value: "not-submitted", label: "Not submitted", icon: XCircle },
  ];

  const allAttachments = useMemo(() => {
    if (!Array.isArray(assignments)) return [] as any[];
    return assignments.flatMap((course: any) => {
      const courseClasses = course.classes ?? [];
      return courseClasses.flatMap((cls: any) =>
        (cls.attachments ?? []).map((a: any) => ({
          ...a,
          _courseId: course.id,
        })),
      );
    });
  }, [assignments]);

  const courseTitleById = useMemo(() => {
    const m = new Map<string, string>();
    (courses ?? []).forEach((c: any) => m.set(c.id, c.title));
    return m;
  }, [courses]);

  const visibleAttachments = useMemo(() => {
    const inCourse =
      currentCourse === ALL_COURSES_VALUE
        ? allAttachments
        : allAttachments.filter((a: any) => a._courseId === currentCourse);

    return inCourse.filter((assignment: any) => {
      if (filterOption === "all") return true;
      if (filterOption === "not-submitted")
        return assignment.submissions.length === 0;
      if (filterOption === "submitted")
        return assignment.submissions.length > 0;
      if (filterOption === "unreviewed") {
        return (
          assignment.submissions.length > 0 &&
          assignment.submissions.some(
            (x: any) => !isFinalReviewStatus(x.review?.status),
          )
        );
      }
      if (filterOption === "reviewed") {
        return (
          assignment.submissions.length > 0 &&
          assignment.submissions.some((x: any) =>
            isFinalReviewStatus(x.review?.status),
          )
        );
      }
      return true;
    });
  }, [allAttachments, currentCourse, filterOption]);

  const modeBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    visibleAttachments.forEach((a: any) => {
      const key = a.submissionMode ?? "OTHER";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [visibleAttachments]);

  const updateCourse = (value: string) => {
    setCurrentCourse(value);
    const params = new URLSearchParams(searchParams.toString());
    if (value === ALL_COURSES_VALUE) {
      params.delete("course");
    } else {
      params.set("course", value);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const updateFilter = (value: string) => {
    setFilterOption(value);
    const params = new URLSearchParams(searchParams.toString());
    if (value === "all") {
      params.delete("filter");
    } else {
      params.set("filter", value);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const goToDetail = (assignmentId: string) => {
    const url = userId
      ? `/assignments/detail?id=${assignmentId}&username=${userId}`
      : `/assignments/detail?id=${assignmentId}`;
    router.push(url);
  };

  const courseChipOptions = [
    { id: ALL_COURSES_VALUE, title: "All courses" },
    ...(courses ?? []).map((c: any) => ({ id: c.id, title: c.title })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={
          currentCourse === ALL_COURSES_VALUE
            ? "All assignments"
            : (courseTitleById.get(currentCourse) ?? "Assignments")
        }
        description={
          <span className="tabular-nums">
            {visibleAttachments.length}{" "}
            {visibleAttachments.length === 1 ? "assignment" : "assignments"}
          </span>
        }
        actions={
          isInstructor ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus />
              New assignment
            </Button>
          ) : undefined
        }
      >
        {modeBreakdown.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2">
            {modeBreakdown.map(([mode, count]) => {
              const meta = getModeMeta(mode);
              const Icon = meta.Icon;
              return (
                <Badge key={mode} variant="muted">
                  <Icon />
                  <span className="text-foreground tabular-nums">
                    {count}
                  </span>{" "}
                  {meta.short}
                </Badge>
              );
            })}
          </div>
        )}
      </PageHeader>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1 lg:flex-1">
          <div className="flex w-max gap-2">
            {courseChipOptions.map((course) => (
              <Button
                key={course.id}
                variant={currentCourse === course.id ? "default" : "outline"}
                size="sm"
                onClick={() => updateCourse(course.id)}
                className="shrink-0 rounded-full"
              >
                {course.title}
              </Button>
            ))}
          </div>
        </div>

        <div className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1 lg:shrink-0">
          <div className="flex w-max gap-2">
            {filterOptions.map((option) => {
              const Icon = option.icon;
              const active = filterOption === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  aria-pressed={active}
                  onClick={() => updateFilter(option.value)}
                  className="shrink-0 rounded-full"
                >
                  <Icon />
                  {option.label}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      {visibleAttachments.length === 0 ? (
        <Card>
          <CardContent className="p-0">
            <NoDataFound
              message="No assignments found"
              description="Try a different course or status filter."
            />
          </CardContent>
        </Card>
      ) : null}
      {isInstructor && (
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>Create assignment</DialogTitle>
              <DialogDescription>
                Pre-create an assignment. You can link it to a class later from
                the class page.
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[70vh] overflow-y-auto pr-2">
              <NewAttachmentPage
                classes={[]}
                courseId={
                  currentCourse !== ALL_COURSES_VALUE ? currentCourse : ""
                }
                classId=""
                onCancel={() => setCreateOpen(false)}
                onComplete={() => {
                  setCreateOpen(false);
                  router.refresh();
                }}
              />
            </ScrollArea>
          </DialogContent>
        </Dialog>
      )}

      {visibleAttachments.length > 0 && (
        <Card className="overflow-hidden">
          <ul className="divide-border divide-y">
            {visibleAttachments.map((assignment: any) => {
              const meta = getModeMeta(assignment.submissionMode);
              const Icon = meta.Icon;
              const courseTitle = courseTitleById.get(assignment._courseId);
              const dueDate = assignment.dueDate
                ? new Date(assignment.dueDate)
                : null;
              const isPastDue = dueDate
                ? dueDate.getTime() < Date.now()
                : false;
              return (
                <li key={assignment.id}>
                  <button
                    type="button"
                    onClick={() => goToDetail(assignment.id)}
                    className="hover:bg-muted/60 focus-visible:ring-ring flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:gap-4 sm:px-5"
                  >
                    <div
                      className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center self-start rounded-lg sm:self-center"
                      aria-hidden
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <h4 className="text-foreground truncate text-sm font-medium">
                          {assignment.title}
                        </h4>
                        <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center text-xs">
                          <span className="text-foreground/80 font-medium">
                            {meta.label}
                          </span>
                          {currentCourse === ALL_COURSES_VALUE &&
                            courseTitle && (
                              <>
                                <Dot />
                                <span className="inline-flex items-center gap-1">
                                  <Layers className="size-3" />
                                  {courseTitle}
                                </span>
                              </>
                            )}
                          {assignment.class?.title && (
                            <>
                              <Dot />
                              <span className="inline-flex items-center gap-1">
                                <ExternalLink className="size-3" />
                                {assignment.class.title}
                              </span>
                            </>
                          )}
                          {dueDate && (
                            <>
                              <Dot />
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 tabular-nums",
                                  isPastDue && "text-destructive",
                                )}
                              >
                                <CalendarDays className="size-3" />
                                {isPastDue ? "Was due " : "Due "}
                                {dueDate.toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end">
                        {isStaff ? (
                          (() => {
                            const total = assignment.submissions.length;
                            const evaluated = assignment.submissions.filter(
                              (s: any) => isFinalReviewStatus(s.review?.status),
                            ).length;
                            const underReview = total - evaluated;
                            return (
                              <>
                                <Badge variant="info" className="tabular-nums">
                                  <CheckCircle />
                                  {evaluated} evaluated
                                </Badge>
                                {underReview > 0 && (
                                  <Badge
                                    variant="warning"
                                    className="tabular-nums"
                                  >
                                    <Clock />
                                    {underReview} under review
                                  </Badge>
                                )}
                                <Badge variant="muted" className="tabular-nums">
                                  {total}{" "}
                                  {total === 1 ? "submission" : "submissions"}
                                </Badge>
                              </>
                            );
                          })()
                        ) : assignment.submissions.length === 0 ? (
                          <Badge variant={isPastDue ? "danger" : "warning"}>
                            <XCircle />
                            Not submitted
                          </Badge>
                        ) : (
                          assignment.submissions.map(
                            (submission: any, index: number) => {
                              const isClickable =
                                (pathname.startsWith("/mentor/") ||
                                  pathname.startsWith("/instructor/")) &&
                                submission.submissionLink;
                              const isReviewed = isFinalReviewStatus(
                                submission.review?.status,
                              );

                              if (!isReviewed) {
                                return (
                                  <Badge
                                    key={index}
                                    variant="warning"
                                    onClick={(e) => {
                                      if (isClickable) {
                                        e.stopPropagation();
                                        router.push(submission.submissionLink);
                                      }
                                    }}
                                  >
                                    <Clock />
                                    Under review
                                  </Badge>
                                );
                              }

                              const total = submission.points.reduce(
                                (sum: number, point: any) => sum + point.score,
                                0,
                              );

                              return (
                                <Badge
                                  key={index}
                                  variant={isClickable ? "info" : "success"}
                                  className="tabular-nums"
                                  onClick={(e) => {
                                    if (isClickable) {
                                      e.stopPropagation();
                                      router.push(submission.submissionLink);
                                    }
                                  }}
                                >
                                  <Trophy />
                                  {isClickable
                                    ? `Score: ${total}`
                                    : "Submitted"}
                                </Badge>
                              );
                            },
                          )
                        )}
                      </div>
                    </div>
                    <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
