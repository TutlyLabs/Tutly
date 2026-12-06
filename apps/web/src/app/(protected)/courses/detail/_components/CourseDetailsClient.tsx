"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpenText,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  Folder,
  FolderOpen,
  Layers,
  Link2,
  ListChecks,
  ListFilter,
  MessagesSquare,
  MonitorPlay,
  NotebookPen,
  Play,
  Plus,
  Radio,
  UserCheck,
  UserX,
  XCircle,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type { SessionUser } from "@/lib/auth";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import { cn } from "@tutly/utils";
import { api } from "@/trpc/react";

import NewClassDialog from "@/app/(protected)/courses/class/_components/newClass";

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

type ClassRow = {
  kind: "class";
  id: string;
  title: string;
  classType: "RECORDED" | "LIVE";
  liveStatus: "live" | "upcoming" | null;
  href: string;
  createdAt: Date;
  folderId: string | null;
  attended: boolean | null;
  attendedDuration: number | null;
};

type AssignmentRow = {
  kind: "assignment";
  id: string;
  title: string;
  href: string;
  dueDate: Date | null;
  hasLink: boolean;
  submitted: boolean;
  createdAt: Date;
  classId: string | null;
  folderId: string | null;
};

type Row = ClassRow | AssignmentRow;

type FolderGroup = {
  id: string;
  title: string;
  rows: Row[];
};

export default function CourseDetailsClient({
  user,
  courseId,
}: {
  user: SessionUser;
  courseId: string;
}) {
  const router = useRouter();
  const isStudent = user.role === "STUDENT";
  const isCourseAdmin =
    user.adminForCourses?.some((c) => c.id === courseId) ?? false;
  const canAddClass =
    user.role === "INSTRUCTOR" || user.role === "ADMIN" || isCourseAdmin;

  const { data: courseResp, isLoading: courseLoading } =
    api.courses.getCourseByCourseId.useQuery({ id: courseId });
  const { data: classesResp, isLoading: classesLoading } =
    api.classes.getClassesByCourseId.useQuery({ courseId });
  const { data: assignmentsResp, isLoading: assignmentsLoading } =
    api.attachments.getCourseAssignments.useQuery({ courseId });
  const { data: courseGroup } = api.chat.getCourseGroup.useQuery({ courseId });
  const { data: attendanceResp } =
    api.attendances.getMyCourseAttendance.useQuery(
      { courseId },
      { enabled: isStudent },
    );

  const attendanceMap = useMemo(() => {
    const m = new Map<string, { attended: boolean; duration: number | null }>();
    const records = attendanceResp ?? [];
    records.forEach((r) => {
      m.set(r.classId, {
        attended: r.attended,
        duration: r.attendedDuration ?? null,
      });
    });
    return m;
  }, [attendanceResp]);

  const course = courseResp;
  const classes = useMemo(() => classesResp ?? [], [classesResp]);
  const assignments = useMemo(() => assignmentsResp ?? [], [assignmentsResp]);

  const isLoading = courseLoading || classesLoading || assignmentsLoading;

  const { groups, totalAssignments, submittedAssignments } = useMemo(() => {
    const classRows: ClassRow[] = classes.map((c) => {
      const ct = c.classType;
      let liveStatus: ClassRow["liveStatus"] = null;
      if (ct === "LIVE") {
        const now = new Date();
        const start = c.startTime ? new Date(c.startTime) : null;
        const end = c.endTime ? new Date(c.endTime) : null;
        if (start && end && now >= start && now <= end) liveStatus = "live";
        else if (start && now < start) liveStatus = "upcoming";
      }
      const att = attendanceMap.get(c.id);
      return {
        kind: "class",
        id: c.id,
        title: c.title,
        classType: ct ?? "RECORDED",
        liveStatus,
        href: `/courses/class?id=${courseId}&classId=${c.id}`,
        createdAt: new Date(c.createdAt as unknown as string),
        folderId: c.folderId ?? null,
        attended: att ? att.attended : null,
        attendedDuration: att?.duration ?? null,
      };
    });

    const assignmentRows: AssignmentRow[] = assignments.map((a) => {
      const cls = a.classId ? classes.find((c) => c.id === a.classId) : null;
      return {
        kind: "assignment",
        id: a.id,
        title: a.title,
        href: `/assignments/detail?id=${a.id}`,
        dueDate: a.dueDate ? new Date(a.dueDate as unknown as string) : null,
        hasLink: Boolean(a.link),
        submitted: isStudent && a.submissions.length > 0,
        createdAt: new Date(a.createdAt as unknown as string),
        classId: a.classId ?? null,
        folderId: cls?.folderId ?? null,
      };
    });

    const totalSubmitted = isStudent
      ? assignmentRows.filter((a) => a.submitted).length
      : 0;

    // Folder order: latest class within each folder wins; folders ranked by
    // their newest class so the most recent unit shows first.
    const classesNewestFirst = [...classes].sort(
      (a, b) =>
        new Date(b.createdAt as unknown as string).getTime() -
        new Date(a.createdAt as unknown as string).getTime(),
    );
    const folderOrder: string[] = [];
    const folderTitles = new Map<string, string>();
    classesNewestFirst.forEach((c) => {
      if (c.folderId && !folderOrder.includes(c.folderId)) {
        folderOrder.push(c.folderId);
        folderTitles.set(c.folderId, c.Folder?.title ?? "Folder");
      }
    });

    const folderGroups: FolderGroup[] = folderOrder.map((fid) => {
      const folderClasses = classRows
        .filter((c) => c.folderId === fid)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const rows: Row[] = [];
      folderClasses.forEach((c) => {
        rows.push(c);
        const linkedAssignments = assignmentRows
          .filter((a) => a.classId === c.id)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        rows.push(...linkedAssignments);
      });
      const orphanFolderAssignments = assignmentRows
        .filter((a) => a.folderId === fid && !a.classId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      rows.push(...orphanFolderAssignments);
      return {
        id: fid,
        title: folderTitles.get(fid) ?? "Folder",
        rows,
      };
    });

    // Classes without a folder — show as a "Lessons" group, latest first.
    const unfolderedClasses = classRows
      .filter((c) => !c.folderId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const unfolderedRows: Row[] = [];
    unfolderedClasses.forEach((c) => {
      unfolderedRows.push(c);
      const linked = assignmentRows
        .filter((a) => a.classId === c.id)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      unfolderedRows.push(...linked);
    });
    if (unfolderedRows.length > 0) {
      folderGroups.unshift({
        id: "__unfoldered__",
        title: "Lessons",
        rows: unfolderedRows,
      });
    }

    // Course-level assignments (no class, no folder) — push to the end.
    const courseLevelAssignments = assignmentRows
      .filter((a) => !a.classId && !a.folderId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    if (courseLevelAssignments.length > 0) {
      folderGroups.push({
        id: "__course_assignments__",
        title: "Course Assignments",
        rows: courseLevelAssignments,
      });
    }

    return {
      groups: folderGroups,
      totalAssignments: assignmentRows.length,
      submittedAssignments: totalSubmitted,
    };
  }, [classes, assignments, courseId, isStudent, attendanceMap]);

  const totalClasses = classes.length;
  const progressPct = isStudent
    ? totalAssignments === 0
      ? 0
      : Math.round((submittedAssignments / totalAssignments) * 100)
    : 0;

  type ViewFilter =
    | "all"
    | "classes"
    | "assignments"
    | "submitted"
    | "pending"
    | "live";
  type SortBy = "default" | "newest" | "oldest" | "title-asc" | "title-desc";

  const [view, setView] = useState<ViewFilter>("all");
  const [sortBy, setSortBy] = useState<SortBy>("default");

  const isFiltered = view !== "all";
  const isSorted = sortBy !== "default";

  const flatRows = useMemo<Row[]>(() => {
    if (!isFiltered && !isSorted) return [];
    const all: Row[] = groups.flatMap((g) => g.rows);
    let rows = all.filter((r) => {
      if (view === "classes") return r.kind === "class";
      if (view === "assignments") return r.kind === "assignment";
      if (view === "submitted") return r.kind === "assignment" && r.submitted;
      if (view === "pending") return r.kind === "assignment" && !r.submitted;
      if (view === "live") return r.kind === "class" && r.classType === "LIVE";
      return true;
    });
    const cmpDate = (a: Row, b: Row) =>
      a.createdAt.getTime() - b.createdAt.getTime();
    const cmpTitle = (a: Row, b: Row) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    if (sortBy === "newest") rows = [...rows].sort((a, b) => -cmpDate(a, b));
    else if (sortBy === "oldest") rows = [...rows].sort(cmpDate);
    else if (sortBy === "title-asc") rows = [...rows].sort(cmpTitle);
    else if (sortBy === "title-desc")
      rows = [...rows].sort((a, b) => -cmpTitle(a, b));
    return rows;
  }, [groups, view, sortBy, isFiltered, isSorted]);

  // Continue takes the student to the most recent class
  const continueHref = useMemo(() => {
    let last: { href: string; createdAt: Date } | null = null;
    for (const g of groups) {
      for (const r of g.rows) {
        if (r.kind === "class") {
          if (!last || r.createdAt > last.createdAt)
            last = { href: r.href, createdAt: r.createdAt };
        }
      }
    }
    return last?.href ?? null;
  }, [groups]);

  const firstClassHref = useMemo(() => {
    for (const g of groups) {
      for (const r of g.rows) {
        if (r.kind === "class") return r.href;
      }
    }
    return null;
  }, [groups]);

  const assignmentsBasePath =
    user.role === "STUDENT" ? "/assignments" : "/tutor/assignments";
  const allAssignmentsHref =
    totalAssignments > 0 ? `${assignmentsBasePath}?course=${courseId}` : null;
  const submittedAssignmentsHref =
    isStudent && totalAssignments > 0
      ? `${assignmentsBasePath}?course=${courseId}&filter=submitted`
      : null;

  return (
    <div className="flex flex-col gap-6">
      <CourseHero
        course={course}
        loading={courseLoading}
        totalClasses={totalClasses}
        totalAssignments={totalAssignments}
        isStudent={isStudent}
        progressPct={progressPct}
        submitted={submittedAssignments}
        continueHref={continueHref}
        lessonsHref={firstClassHref}
        assignmentsHref={allAssignmentsHref}
        submittedHref={submittedAssignmentsHref}
        onBack={() => router.back()}
        actions={
          canAddClass ? (
            <NewClassDialog
              courseId={courseId}
              trigger={
                <Button variant="outline">
                  <Plus />
                  Add class
                </Button>
              }
            />
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_320px]">
        <main className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-foreground text-base font-semibold">
              Course content
            </h2>
            {!isLoading && groups.length > 0 && (
              <ContentToolbar
                view={view}
                setView={setView}
                sortBy={sortBy}
                setSortBy={setSortBy}
                isStudent={isStudent}
              />
            )}
          </div>

          {isLoading && <ContentSkeleton />}

          {!isLoading && groups.length === 0 && (
            <Card>
              <EmptyState
                icon={<Layers />}
                title="Nothing here yet"
                description={
                  canAddClass
                    ? "Add a class to start filling out this course."
                    : "Lessons and assignments will appear here once they are added."
                }
                action={
                  canAddClass ? (
                    <NewClassDialog
                      courseId={courseId}
                      trigger={
                        <Button size="sm">
                          <Plus />
                          Add your first class
                        </Button>
                      }
                    />
                  ) : undefined
                }
              />
            </Card>
          )}

          {!isLoading &&
            groups.length > 0 &&
            (isFiltered || isSorted) &&
            (flatRows.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<ListFilter />}
                  title="No items match these filters"
                  description="Try a different filter or go back to all content."
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setView("all");
                        setSortBy("default");
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
                  <h3 className="text-foreground text-sm font-semibold">
                    {VIEW_LABEL[view]}
                  </h3>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {flatRows.length} {flatRows.length === 1 ? "item" : "items"}
                  </span>
                </div>
                <ul className="divide-y">
                  {flatRows.map((row) => (
                    <ItemRow
                      key={`${row.kind}-${row.id}`}
                      row={row}
                      isStudent={isStudent}
                    />
                  ))}
                </ul>
              </Card>
            ))}

          {!isLoading && groups.length > 0 && !isFiltered && !isSorted && (
            <div className="flex flex-col gap-4">
              {groups.map((g, idx) => (
                <FolderSection
                  key={g.id}
                  group={g}
                  isStudent={isStudent}
                  defaultOpen={idx === 0}
                />
              ))}
            </div>
          )}
        </main>

        <aside className="flex flex-col gap-4">
          <SummaryCard
            totalClasses={totalClasses}
            totalAssignments={totalAssignments}
            isStudent={isStudent}
            submittedAssignments={submittedAssignments}
            progressPct={progressPct}
            startDate={course?.startDate ?? null}
            endDate={course?.endDate ?? null}
          />
          {courseGroup && (
            <Link
              href={`/community?g=${courseGroup.groupId}`}
              className="bg-card hover:border-foreground/20 block rounded-xl border p-4 shadow-xs transition-[border-color,box-shadow] hover:shadow-sm sm:p-5"
            >
              <div className="flex items-center gap-3">
                <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                  <MessagesSquare className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-foreground text-sm font-semibold">
                    Course discussion
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Ask questions, share progress
                  </p>
                </div>
                <ArrowRight className="text-muted-foreground size-4 shrink-0" />
              </div>
            </Link>
          )}
          <AwardCard isStudent={isStudent} progressPct={progressPct} />
        </aside>
      </div>
    </div>
  );
}

type ContentView =
  | "all"
  | "classes"
  | "assignments"
  | "submitted"
  | "pending"
  | "live";
type ContentSort = "default" | "newest" | "oldest" | "title-asc" | "title-desc";

const VIEW_LABEL: Record<ContentView, string> = {
  all: "All content",
  classes: "Classes",
  assignments: "Assignments",
  submitted: "Submitted",
  pending: "Pending",
  live: "Live",
};

const SORT_LABEL: Record<ContentSort, string> = {
  default: "Default order",
  newest: "Newest first",
  oldest: "Oldest first",
  "title-asc": "Title A → Z",
  "title-desc": "Title Z → A",
};

function ContentToolbar({
  view,
  setView,
  sortBy,
  setSortBy,
  isStudent,
}: {
  view: ContentView;
  setView: (v: ContentView) => void;
  sortBy: ContentSort;
  setSortBy: (v: ContentSort) => void;
  isStudent: boolean;
}) {
  const tabs: { value: ContentView; label: string; Icon: typeof Eye }[] = [
    { value: "all", label: "All", Icon: Eye },
    { value: "classes", label: "Classes", Icon: MonitorPlay },
    { value: "assignments", label: "Assignments", Icon: NotebookPen },
    ...(isStudent
      ? ([
          { value: "submitted", label: "Submitted", Icon: CheckCircle2 },
          { value: "pending", label: "Pending", Icon: XCircle },
        ] as const)
      : []),
    { value: "live", label: "Live", Icon: Radio },
  ];

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="flex max-w-full items-center gap-2 overflow-x-auto">
        {tabs.map((t) => {
          const active = view === t.value;
          return (
            <Button
              key={t.value}
              type="button"
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              onClick={() => setView(t.value)}
              className="shrink-0 rounded-full"
            >
              <t.Icon />
              {t.label}
            </Button>
          );
        })}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              "shrink-0 rounded-full",
              sortBy !== "default" && "border-primary/40 text-primary",
            )}
            aria-label="Sort"
          >
            <ListFilter />
            <span className="hidden sm:inline">{SORT_LABEL[sortBy]}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuLabel className="text-muted-foreground text-xs font-medium">
            Sort by
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sortBy}
            onValueChange={(v) => setSortBy(v as ContentSort)}
          >
            {(Object.keys(SORT_LABEL) as ContentSort[]).map((k) => (
              <DropdownMenuRadioItem
                key={k}
                value={k}
                className="cursor-pointer"
              >
                {SORT_LABEL[k]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function CourseHero({
  course,
  loading,
  totalClasses,
  totalAssignments,
  isStudent,
  progressPct,
  submitted,
  continueHref,
  lessonsHref,
  assignmentsHref,
  submittedHref,
  onBack,
  actions,
}: {
  course:
    | { title: string; image: string | null; slug: string | null }
    | null
    | undefined;
  loading: boolean;
  totalClasses: number;
  totalAssignments: number;
  isStudent: boolean;
  progressPct: number;
  submitted: number;
  continueHref: string | null;
  lessonsHref: string | null;
  assignmentsHref: string | null;
  submittedHref: string | null;
  onBack: () => void;
  actions?: ReactNode;
}) {
  const backButton = (
    <button
      type="button"
      onClick={onBack}
      className="hover:text-foreground inline-flex cursor-pointer items-center gap-1 transition-colors"
    >
      <ArrowLeft className="size-3.5" />
      Back to courses
    </button>
  );

  if (loading) {
    return (
      <div className="flex items-start gap-4">
        <Skeleton className="size-14 shrink-0 rounded-xl sm:size-16" />
        <PageHeader
          className="min-w-0 flex-1"
          eyebrow={backButton}
          title={<Skeleton className="h-7 w-56 max-w-full" />}
        >
          <Skeleton className="h-4 w-64 max-w-full" />
        </PageHeader>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-4">
      <div className="bg-muted relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border sm:size-16">
        {course?.image ? (
          <Image
            src={course.image}
            alt={course.title}
            fill
            sizes="64px"
            className="object-cover"
          />
        ) : (
          <BookOpenText className="text-muted-foreground size-6" />
        )}
      </div>
      <PageHeader
        className="min-w-0 flex-1"
        eyebrow={backButton}
        title={course?.title ?? "Course"}
        actions={
          <>
            {actions}
            {continueHref && (
              <Button asChild>
                <Link href={continueHref}>
                  <Play className="fill-current" />
                  {isStudent && submitted > 0 ? "Continue" : "Start learning"}
                </Link>
              </Button>
            )}
          </>
        }
      >
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
          <StatLink href={lessonsHref}>
            <MonitorPlay className="size-4" />
            {totalClasses} {totalClasses === 1 ? "lesson" : "lessons"}
          </StatLink>
          <StatLink href={assignmentsHref}>
            <NotebookPen className="size-4" />
            {totalAssignments}{" "}
            {totalAssignments === 1 ? "assignment" : "assignments"}
          </StatLink>
          {isStudent && totalAssignments > 0 && (
            <StatLink href={submittedHref}>
              <ListChecks className="size-4" />
              {submitted}/{totalAssignments} submitted
            </StatLink>
          )}
        </div>
        {isStudent && totalAssignments > 0 && (
          <div className="flex items-center gap-2 pt-1 text-xs">
            <div className="bg-muted relative h-1.5 w-40 max-w-full overflow-hidden rounded-full">
              <div
                className="bg-primary absolute inset-y-0 left-0 rounded-full transition-[width]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-muted-foreground tabular-nums">
              {progressPct}%
            </span>
          </div>
        )}
      </PageHeader>
    </div>
  );
}

function StatLink({
  href,
  children,
}: {
  href: string | null;
  children: ReactNode;
}) {
  if (!href) {
    return <span className="inline-flex items-center gap-1.5">{children}</span>;
  }
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="hover:text-foreground inline-flex items-center gap-1.5 underline-offset-4 transition-colors hover:underline"
    >
      {children}
    </Link>
  );
}

function FolderSection({
  group,
  isStudent,
  defaultOpen,
}: {
  group: FolderGroup;
  isStudent: boolean;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  const total = group.rows.length;
  const completed = isStudent
    ? group.rows.filter((r) => r.kind === "assignment" && r.submitted).length
    : 0;
  const totalAssignmentsInGroup = group.rows.filter(
    (r) => r.kind === "assignment",
  ).length;

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="hover:bg-muted/60 flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors sm:px-5"
      >
        <div className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
          {open ? (
            <FolderOpen className="size-4" />
          ) : (
            <Folder className="size-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-foreground truncate text-sm font-semibold">
            {group.title}
          </h3>
          <p className="text-muted-foreground text-xs tabular-nums">
            {total} {total === 1 ? "item" : "items"}
            {isStudent && totalAssignmentsInGroup > 0 && (
              <>
                {" · "}
                {completed}/{totalAssignmentsInGroup} done
              </>
            )}
          </p>
        </div>
        {isStudent && totalAssignmentsInGroup > 0 && (
          <div className="hidden sm:block">
            <div className="bg-muted relative h-1.5 w-24 overflow-hidden rounded-full">
              <div
                className="bg-primary absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${
                    totalAssignmentsInGroup === 0
                      ? 0
                      : (completed / totalAssignmentsInGroup) * 100
                  }%`,
                }}
              />
            </div>
          </div>
        )}
        <ChevronDown
          className={cn(
            "text-muted-foreground size-4 shrink-0 transition-transform",
            !open && "-rotate-90",
          )}
        />
      </button>
      {open && (
        <ul className="divide-y border-t">
          {group.rows.map((row) => (
            <ItemRow
              key={`${row.kind}-${row.id}`}
              row={row}
              isStudent={isStudent}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

function ItemRow({ row, isStudent }: { row: Row; isStudent: boolean }) {
  const isAssignment = row.kind === "assignment";
  const isComplete = isAssignment && (row as AssignmentRow).submitted;

  return (
    <li>
      <Link
        href={row.href}
        className="hover:bg-muted/60 flex items-center gap-3 px-4 py-3 transition-colors sm:px-5"
      >
        <StatusIndicator
          kind={row.kind}
          complete={isComplete}
          live={row.kind === "class" ? row.liveStatus : null}
          isStudent={isStudent}
        />

        <div className="min-w-0 flex-1">
          <p className="text-foreground truncate text-sm font-medium">
            {row.title}
          </p>
          <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
            {row.kind === "class" ? (
              <>
                <span>
                  {row.classType === "LIVE" ? "Live class" : "Recorded lesson"}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <CalendarDays className="size-3.5" />
                  {row.createdAt.toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
                {isStudent && row.attended === true && (
                  <span className="text-success inline-flex items-center gap-1 tabular-nums">
                    <UserCheck className="size-3.5" />
                    {row.attendedDuration && row.attendedDuration > 0
                      ? `Attended · ${formatDuration(row.attendedDuration)}`
                      : "Attended"}
                  </span>
                )}
                {isStudent && row.attended === false && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="text-destructive inline-flex cursor-help items-center gap-1 tabular-nums">
                          <UserX className="size-3.5" />
                          {row.attendedDuration && row.attendedDuration > 0
                            ? `Absent · ${formatDuration(row.attendedDuration)}`
                            : "Absent"}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="text-xs">
                          {row.attendedDuration && row.attendedDuration > 0
                            ? "Joined briefly but below the minimum attendance criteria set by the instructor"
                            : "You did not join this class"}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </>
            ) : (
              <>
                <span>Assignment</span>
                {row.dueDate && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <CalendarDays className="size-3.5" />
                    Due{" "}
                    {row.dueDate.toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                )}
                {row.hasLink && (
                  <span className="inline-flex items-center gap-1">
                    <Link2 className="size-3.5" />
                    External link
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="shrink-0">
          {row.kind === "class" ? (
            row.liveStatus === "live" ? (
              <Badge variant="danger">
                <span className="bg-destructive inline-block size-1.5 animate-pulse rounded-full" />
                Live
              </Badge>
            ) : row.liveStatus === "upcoming" ? (
              <Badge variant="info">Upcoming</Badge>
            ) : (
              <Badge variant="secondary">Class</Badge>
            )
          ) : isStudent ? (
            <Badge variant={isComplete ? "success" : "warning"}>
              {isComplete ? "Submitted" : "Pending"}
            </Badge>
          ) : (
            <Badge variant="muted">Assignment</Badge>
          )}
        </div>
      </Link>
    </li>
  );
}

function StatusIndicator({
  kind,
  complete,
  live,
  isStudent,
}: {
  kind: "class" | "assignment";
  complete: boolean;
  live: "live" | "upcoming" | null;
  isStudent: boolean;
}) {
  const tile = "grid size-9 shrink-0 place-items-center rounded-lg";
  if (kind === "class") {
    if (live === "live") {
      return (
        <div className={cn(tile, "bg-destructive/12 text-destructive")}>
          <Radio className="size-4" />
        </div>
      );
    }
    return (
      <div className={cn(tile, "bg-primary/10 text-primary")}>
        <MonitorPlay className="size-4" />
      </div>
    );
  }
  if (isStudent && complete) {
    return (
      <div className={cn(tile, "bg-success/12 text-success")}>
        <Check className="size-4" />
      </div>
    );
  }
  return (
    <div className={cn(tile, "bg-muted text-muted-foreground")}>
      <NotebookPen className="size-4" />
    </div>
  );
}

function SummaryCard({
  totalClasses,
  totalAssignments,
  isStudent,
  submittedAssignments,
  progressPct,
  startDate,
  endDate,
}: {
  totalClasses: number;
  totalAssignments: number;
  isStudent: boolean;
  submittedAssignments: number;
  progressPct: number;
  startDate: Date | string | null;
  endDate: Date | string | null;
}) {
  const fmt = (d: Date | string | null) =>
    d
      ? new Date(d).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : null;
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="text-foreground text-base font-semibold">Summary</h3>
      <dl className="mt-3 space-y-2.5 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">Lessons</dt>
          <dd className="text-foreground font-medium tabular-nums">
            {totalClasses}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">Assignments</dt>
          <dd className="text-foreground font-medium tabular-nums">
            {totalAssignments}
          </dd>
        </div>
        {isStudent && totalAssignments > 0 && (
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Completed</dt>
            <dd className="text-foreground font-medium tabular-nums">
              {submittedAssignments}/{totalAssignments}
            </dd>
          </div>
        )}
        {fmt(startDate) && (
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Started</dt>
            <dd className="text-foreground font-medium tabular-nums">
              {fmt(startDate)}
            </dd>
          </div>
        )}
        {fmt(endDate) && (
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Ends</dt>
            <dd className="text-foreground font-medium tabular-nums">
              {fmt(endDate)}
            </dd>
          </div>
        )}
      </dl>
      {isStudent && totalAssignments > 0 && (
        <div className="mt-4">
          <div className="text-muted-foreground mb-1.5 flex items-center justify-between text-xs">
            <span>Progress</span>
            <span className="tabular-nums">{progressPct}%</span>
          </div>
          <div className="bg-muted relative h-1.5 overflow-hidden rounded-full">
            <div
              className="bg-primary absolute inset-y-0 left-0 rounded-full transition-[width]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </Card>
  );
}

function AwardCard({
  isStudent,
  progressPct,
}: {
  isStudent: boolean;
  progressPct: number;
}) {
  if (!isStudent) return null;
  const earned = progressPct >= 100;
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-lg",
            earned
              ? "bg-success/12 text-success"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Award className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-foreground text-sm font-semibold">
            {earned ? "Course complete" : "Course completion"}
          </p>
          <p className="text-muted-foreground text-xs">
            {earned
              ? "Nice work, every assignment is submitted."
              : "Submit every assignment to unlock the badge."}
          </p>
        </div>
      </div>
    </Card>
  );
}

function ContentSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1].map((s) => (
        <Card key={s} className="overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <Skeleton className="size-9 rounded-lg" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="divide-y border-t">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 px-4 py-3 sm:px-5"
              >
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-5 w-16 rounded-md" />
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
