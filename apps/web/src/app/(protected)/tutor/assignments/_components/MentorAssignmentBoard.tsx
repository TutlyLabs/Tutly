"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle,
  ChevronRight,
  Clock,
  Filter,
  Search,
  XCircle,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Input } from "@tutly/ui/input";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { UserLink } from "@/components/UserLink";
import NoDataFound from "@/components/NoDataFound";
import type { Course, User } from "@tutly/db/browser";

import { api } from "@/trpc/react";

type StudentWithRelations = User & {
  course: Course[];
  enrolledUsers: {
    courseId: string;
    mentorUsername: string;
  }[];
};

type CourseWithRelations = Course & {
  classes: { id: string; createdAt: Date }[];
  _count: { classes: number };
};

const MentorAssignmentBoard = ({
  courses,
  students,
  role,
  currentUser,
}: {
  courses: CourseWithRelations[];
  students: StudentWithRelations[];
  role: string;
  currentUser: { username: string };
}) => {
  const router = useRouter();
  const [currentCourse, setCurrentCourse] = useState<string>(
    courses[0]?.id || "",
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filterBy, setFilterBy] = useState<
    "all" | "fully" | "partial" | "none" | "pending"
  >("all");
  const [sortBy, setSortBy] = useState<"name" | "submitted" | "evaluated">(
    "submitted",
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => setIsMounted(true), []);

  const statsQuery = api.assignments.getCourseStudentStats.useQuery(
    { courseId: currentCourse },
    { enabled: Boolean(currentCourse) },
  );

  const totalAssignments = statsQuery.data?.totalAssignments ?? 0;
  const statsByUser = useMemo(
    () => statsQuery.data?.stats ?? {},
    [statsQuery.data],
  );

  const visibleStudents = useMemo(() => {
    const filtered = students.filter((student: StudentWithRelations) => {
      if (student.role !== "STUDENT") return false;
      if (role === "MENTOR") {
        if (
          !student.enrolledUsers?.some(
            (x) =>
              x.mentorUsername === currentUser.username &&
              x.courseId === currentCourse,
          )
        )
          return false;
      } else {
        if (!student.enrolledUsers?.some((x) => x.courseId === currentCourse))
          return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        student.name.toLowerCase().includes(q) ||
        student.username.toLowerCase().includes(q)
      );
    });

    const list = filtered
      .map((s) => {
        const stat = statsByUser[s.username] ?? {
          submitted: 0,
          evaluated: 0,
          testsPassed: 0,
          testsFailed: 0,
        };
        return {
          ...s,
          _submitted: stat.submitted,
          _evaluated: stat.evaluated,
          _testsPassed: (stat as { testsPassed?: number }).testsPassed ?? 0,
          _testsFailed: (stat as { testsFailed?: number }).testsFailed ?? 0,
          _underReview: Math.max(0, stat.submitted - stat.evaluated),
          _missing: Math.max(0, totalAssignments - stat.submitted),
        };
      })
      .filter((s: any) => {
        if (filterBy === "all") return true;
        if (filterBy === "none") return s._submitted === 0;
        if (filterBy === "pending") return s._underReview > 0;
        if (filterBy === "fully")
          return totalAssignments > 0 && s._submitted >= totalAssignments;
        if (filterBy === "partial")
          return s._submitted > 0 && s._submitted < totalAssignments;
        return true;
      });

    list.sort((a: any, b: any) => {
      let cmp = 0;
      if (sortBy === "name") cmp = a.name.localeCompare(b.name);
      else if (sortBy === "submitted") cmp = a._submitted - b._submitted;
      else if (sortBy === "evaluated") cmp = a._evaluated - b._evaluated;
      return sortOrder === "asc" ? cmp : -cmp;
    });

    return list;
  }, [
    students,
    role,
    currentUser.username,
    currentCourse,
    searchQuery,
    filterBy,
    sortBy,
    sortOrder,
    statsByUser,
    totalAssignments,
  ]);

  const aggregate = useMemo(() => {
    const totalStudents = visibleStudents.length;
    const fullySubmitted = visibleStudents.filter(
      (s: any) => totalAssignments > 0 && s._submitted >= totalAssignments,
    ).length;
    const noSubmissions = visibleStudents.filter(
      (s: any) => s._submitted === 0,
    ).length;
    return { totalStudents, fullySubmitted, noSubmissions };
  }, [visibleStudents, totalAssignments]);

  if (!isMounted) return null;

  const currentCourseTitle =
    courses.find((c) => c.id === currentCourse)?.title ?? "Submissions";

  const toggleSort = (key: "name" | "submitted" | "evaluated") => {
    if (sortBy === key) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(key);
      setSortOrder(key === "name" ? "asc" : "desc");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Submissions"
        title={currentCourseTitle}
        description={
          <span className="tabular-nums">
            {aggregate.totalStudents}{" "}
            {aggregate.totalStudents === 1 ? "student" : "students"} ·{" "}
            {totalAssignments}{" "}
            {totalAssignments === 1 ? "assignment" : "assignments"} in this
            course
          </span>
        }
      >
        {totalAssignments > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2">
            <Badge variant="success" className="tabular-nums">
              <CheckCircle />
              {aggregate.fullySubmitted} fully submitted
            </Badge>
            <Badge variant="danger" className="tabular-nums">
              <XCircle />
              {aggregate.noSubmissions} no submissions
            </Badge>
          </div>
        )}
      </PageHeader>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
        <div className="-mx-4 min-w-0 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1 lg:flex-1">
          <div className="flex w-max gap-2">
            {courses
              .filter((c) => c.isPublished !== false)
              .map((course) => (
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

        <div className="flex shrink-0 items-center gap-2">
          <div className="relative flex-1 lg:w-56 lg:flex-none">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search students..."
              aria-label="Search students"
              className="pl-9"
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className={cn(
                  "relative shrink-0",
                  filterBy !== "all" && "border-primary/40 text-primary",
                )}
                aria-label="Filter and sort"
              >
                <Filter />
                {filterBy !== "all" && (
                  <span className="bg-primary absolute top-1.5 right-1.5 size-1.5 rounded-full" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="text-muted-foreground text-xs font-medium">
                Filter
              </DropdownMenuLabel>
              {(
                [
                  { key: "all", label: "All students" },
                  { key: "fully", label: "Fully submitted" },
                  { key: "partial", label: "Partially submitted" },
                  { key: "pending", label: "Has pending review" },
                  { key: "none", label: "No submissions" },
                ] as const
              ).map((opt) => (
                <DropdownMenuItem
                  key={opt.key}
                  onSelect={() => setFilterBy(opt.key)}
                  className="flex items-center justify-between"
                >
                  <span
                    className={cn(
                      filterBy === opt.key && "text-primary font-medium",
                    )}
                  >
                    {opt.label}
                  </span>
                  {filterBy === opt.key && (
                    <Check className="text-primary size-4" />
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-muted-foreground text-xs font-medium">
                Sort by
              </DropdownMenuLabel>
              {(
                [
                  { key: "submitted", label: "Submitted" },
                  { key: "evaluated", label: "Evaluated" },
                  { key: "name", label: "Name" },
                ] as const
              ).map((opt) => (
                <DropdownMenuItem
                  key={opt.key}
                  onSelect={() => toggleSort(opt.key)}
                  className="flex items-center justify-between"
                >
                  <span
                    className={cn(
                      sortBy === opt.key && "text-primary font-medium",
                    )}
                  >
                    {opt.label}
                  </span>
                  {sortBy === opt.key &&
                    (sortOrder === "asc" ? (
                      <ArrowUp className="text-primary size-4" />
                    ) : (
                      <ArrowDown className="text-primary size-4" />
                    ))}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() =>
                  setSortOrder(sortOrder === "asc" ? "desc" : "asc")
                }
                className="text-muted-foreground text-xs"
              >
                Toggle order ({sortOrder === "asc" ? "ascending" : "descending"}
                )
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {statsQuery.isLoading ? (
        <Card className="divide-border divide-y">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-5 w-32" />
            </div>
          ))}
        </Card>
      ) : visibleStudents.length === 0 ? (
        <Card>
          <NoDataFound
            message="No students found"
            description="Try a different course, search or filter."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-border divide-y">
            {visibleStudents.map((student: any, index: number) => {
              const total = totalAssignments;
              const submitted = student._submitted;
              const evaluated = student._evaluated;
              const underReview = student._underReview;
              const completionPct =
                total > 0 ? Math.round((submitted / total) * 100) : 0;
              return (
                <li key={student.id ?? student.username}>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        `/tutor/assignments/student?id=${student.username}`,
                      )
                    }
                    className="hover:bg-muted/60 focus-visible:ring-ring flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:gap-4 sm:px-5"
                  >
                    <span className="text-muted-foreground hidden w-6 text-center text-xs font-medium tabular-nums sm:inline">
                      {index + 1}
                    </span>
                    <UserLink username={student.username} stopPropagation>
                      <Image
                        src={student.image || "/placeholder.jpg"}
                        width={36}
                        height={36}
                        alt={student.name}
                        className="size-9 shrink-0 rounded-full object-cover transition-opacity hover:opacity-80"
                      />
                    </UserLink>
                    <div className="min-w-0 flex-1">
                      <div className="text-foreground truncate text-sm font-medium">
                        {student.name}
                      </div>
                      <div className="text-muted-foreground truncate text-xs">
                        @{student.username}
                      </div>
                    </div>
                    <div className="hidden w-40 shrink-0 flex-col gap-1 md:flex">
                      <div className="text-muted-foreground flex items-center justify-between text-xs font-medium tabular-nums">
                        <span>{completionPct}%</span>
                        <span>
                          {submitted}/{total}
                        </span>
                      </div>
                      <div className="bg-muted flex h-1.5 w-full overflow-hidden rounded-full">
                        {total > 0 && evaluated > 0 && (
                          <div
                            className="bg-success h-full"
                            style={{
                              width: `${(evaluated / total) * 100}%`,
                            }}
                          />
                        )}
                        {total > 0 && underReview > 0 && (
                          <div
                            className="bg-warning h-full"
                            style={{
                              width: `${(underReview / total) * 100}%`,
                            }}
                          />
                        )}
                      </div>
                    </div>
                    <div className="hidden w-28 shrink-0 justify-end lg:flex">
                      <Badge variant="info" className="tabular-nums">
                        <CheckCircle />
                        {evaluated} evaluated
                      </Badge>
                    </div>
                    <div className="hidden w-24 shrink-0 justify-end lg:flex">
                      {underReview > 0 ? (
                        <Badge variant="warning" className="tabular-nums">
                          <Clock />
                          {underReview} pending
                        </Badge>
                      ) : null}
                    </div>
                    <div className="hidden w-24 shrink-0 justify-end xl:flex">
                      {student._testsPassed + student._testsFailed > 0 ? (
                        <Badge
                          variant={
                            student._testsFailed === 0 ? "success" : "danger"
                          }
                          className="tabular-nums"
                          title={`${student._testsPassed} passed · ${student._testsFailed} failed`}
                        >
                          <CheckCircle />
                          {student._testsPassed}/
                          {student._testsPassed + student._testsFailed} tests
                        </Badge>
                      ) : null}
                    </div>
                    <div className="hidden w-28 shrink-0 justify-end sm:flex">
                      <Badge variant="muted" className="tabular-nums">
                        {submitted}/{total} submitted
                      </Badge>
                    </div>
                    <div className="flex shrink-0 items-center justify-end sm:hidden">
                      <Badge variant="info" className="tabular-nums">
                        {evaluated}/{total}
                      </Badge>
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
};

export default MentorAssignmentBoard;
