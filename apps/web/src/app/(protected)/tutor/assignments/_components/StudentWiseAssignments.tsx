"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  ExternalLink,
  Eye,
  FileCode2,
  GitBranch,
  Globe,
  Mail,
  Sparkles,
  Terminal,
  Trophy,
  XCircle,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { PageHeader } from "@tutly/ui/page-header";
import NoDataFound from "@/components/NoDataFound";
import { UserLink } from "@/components/UserLink";
import { cn } from "@tutly/utils";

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
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  HTML_CSS_JS: { label: "HTML / CSS / JS", Icon: Globe },
  REACT: { label: "React", Icon: Sparkles },
  EXTERNAL_LINK: { label: "External link", Icon: ExternalLink },
  SANDBOX: { label: "Sandbox", Icon: FileCode2 },
  WORKSPACE: { label: "Workspace", Icon: Terminal },
  GIT: { label: "Git", Icon: GitBranch },
};

function getModeMeta(mode?: string) {
  if (mode && mode in MODE_META) return MODE_META[mode as SubmissionMode];
  return { label: "Assignment", Icon: Code2 };
}

function Dot() {
  return (
    <span aria-hidden className="text-muted-foreground/40 mx-2 select-none">
      ·
    </span>
  );
}

type SimpleCourse = { id: string; title: string };

type Student = {
  username: string;
  name: string;
  image: string | null;
  email: string | null;
};

export default function StudentWiseAssignments({
  courses,
  assignments,
  userId,
  student,
}: {
  courses: SimpleCourse[];
  assignments: any[];
  userId: string;
  student?: Student | null;
}) {
  const router = useRouter();
  const [currentCourse, setCurrentCourse] = useState<string>(
    courses[0]?.id || "",
  );
  const [filterOption, setFilterOption] = useState<string>("all");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => setIsMounted(true), []);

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

  const visibleAttachments = useMemo(() => {
    const inCourse = allAttachments.filter(
      (a: any) => a._courseId === currentCourse,
    );
    return inCourse.filter((assignment: any) => {
      if (filterOption === "all") return true;
      if (filterOption === "not-submitted")
        return assignment.submissions.length === 0;
      if (filterOption === "submitted")
        return assignment.submissions.length > 0;
      if (filterOption === "unreviewed") {
        return (
          assignment.submissions.length > 0 &&
          assignment.submissions.some((x: any) => x.points.length === 0)
        );
      }
      if (filterOption === "reviewed") {
        return (
          assignment.submissions.length > 0 &&
          assignment.submissions.some((x: any) => x.points.length > 0)
        );
      }
      return true;
    });
  }, [allAttachments, currentCourse, filterOption]);

  const aggregate = useMemo(() => {
    const courseAttachments = allAttachments.filter(
      (a: any) => a._courseId === currentCourse,
    );
    const total = courseAttachments.length;
    const submitted = courseAttachments.filter(
      (a: any) => a.submissions.length > 0,
    ).length;
    const reviewed = courseAttachments.filter((a: any) =>
      a.submissions.some((s: any) => s.points.length > 0),
    ).length;
    return { total, submitted, reviewed };
  }, [allAttachments, currentCourse]);

  if (!isMounted) return null;

  const filterOptions = [
    { value: "all", label: "All", icon: Eye },
    { value: "submitted", label: "Submitted", icon: CheckCircle2 },
    { value: "reviewed", label: "Reviewed", icon: CheckCircle },
    { value: "unreviewed", label: "Unreviewed", icon: Clock },
    { value: "not-submitted", label: "Not submitted", icon: XCircle },
  ];

  const goToDetail = (assignmentId: string) => {
    router.push(`/assignments/detail?id=${assignmentId}&username=${userId}`);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <Link
            href="/tutor/assignments/submissions"
            className="hover:text-foreground inline-flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to submissions
          </Link>
        }
        title={
          <span className="flex min-w-0 items-center gap-3">
            {student && (
              <UserLink username={student.username} stopPropagation>
                <Image
                  src={student.image || "/placeholder.jpg"}
                  width={40}
                  height={40}
                  alt={student.name}
                  className="bg-muted size-10 shrink-0 rounded-full object-cover transition-opacity hover:opacity-80"
                />
              </UserLink>
            )}
            <span className="truncate">{student?.name ?? userId}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center">
            <span>@{student?.username ?? userId}</span>
            {student?.email && (
              <>
                <Dot />
                <a
                  href={`mailto:${student.email}`}
                  className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Mail className="size-3.5" />
                  {student.email}
                </a>
              </>
            )}
          </span>
        }
      >
        {aggregate.total > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2">
            <Badge variant="info" className="tabular-nums">
              <CheckCircle />
              {aggregate.reviewed} reviewed
            </Badge>
            <Badge variant="success" className="tabular-nums">
              <CheckCircle2 />
              {aggregate.submitted}/{aggregate.total} submitted
            </Badge>
            <Badge variant="danger" className="tabular-nums">
              <XCircle />
              {aggregate.total - aggregate.submitted} not submitted
            </Badge>
          </div>
        )}
      </PageHeader>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1 lg:flex-1">
          <div className="flex w-max gap-2">
            {courses.map((course) => (
              <Button
                key={course.id}
                variant={currentCourse === course.id ? "default" : "outline"}
                size="sm"
                onClick={() => setCurrentCourse(course.id)}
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
                  onClick={() => setFilterOption(option.value)}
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
          <NoDataFound
            message="No assignments found"
            description="Try a different course or status filter."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-border divide-y">
            {visibleAttachments.map((assignment: any) => {
              const meta = getModeMeta(assignment.submissionMode);
              const Icon = meta.Icon;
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
                        {assignment.submissions.length === 0 ? (
                          <Badge variant={isPastDue ? "danger" : "warning"}>
                            <XCircle />
                            Not submitted
                          </Badge>
                        ) : (
                          assignment.submissions.map(
                            (submission: any, index: number) => {
                              if (submission.points.length === 0) {
                                return (
                                  <Badge key={index} variant="warning">
                                    <Clock />
                                    Under review
                                  </Badge>
                                );
                              }
                              const total = submission.points.reduce(
                                (sum: number, point: any) =>
                                  sum + (point.score || 0),
                                0,
                              );
                              return (
                                <Badge
                                  key={index}
                                  variant="info"
                                  className="tabular-nums"
                                >
                                  <Trophy />
                                  Score: {total}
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
