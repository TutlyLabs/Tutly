"use client";

import {
  AlertTriangle,
  Copy,
  Info,
  MessageCircle,
  RefreshCw,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@tutly/ui/tooltip";
import { cn } from "@tutly/utils";
import { UserLink } from "@/components/UserLink";
import { api } from "@/trpc/react";

import {
  buildShareMessage,
  dateTimeIST,
  mentorDisplay,
  relativeIST,
  shortIST,
  type AssignmentRow,
  type CourseReport,
  type MentorRow,
} from "./report-utils";

const ALL = "__all__";
const UNASSIGNED = "__unassigned__";

export default function GlimpseClient() {
  const [courseId, setCourseId] = useState<string>(ALL);
  const [mentorKey, setMentorKey] = useState<string>(ALL);
  const [staleDays, setStaleDays] = useState(7);
  const [recentDays, setRecentDays] = useState(7);

  const reportQ = api.glimpse.getCohortReport.useQuery({
    staleDays,
    recentDays,
  });

  const report = reportQ.data ?? null;

  const courses = report?.courses ?? [];
  const selectedCourse =
    courseId === ALL ? null : (courses.find((c) => c.id === courseId) ?? null);

  useEffect(() => {
    setMentorKey(ALL);
  }, [courseId]);

  const visibleMentors = selectedCourse?.mentorRows ?? [];
  const selectedMentor =
    selectedCourse && mentorKey !== ALL
      ? (visibleMentors.find(
          (m) => (m.mentorUsername ?? UNASSIGNED) === mentorKey,
        ) ?? null)
      : null;

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied — paste anywhere.");
    } catch {
      toast.error("Couldn't copy to clipboard.");
    }
  };

  const scopedMessage = useMemo(() => {
    if (!report) return "";
    if (selectedMentor && selectedCourse) {
      return buildShareMessage({
        report,
        scope: {
          kind: "mentor",
          courseId: selectedCourse.id,
          mentorUsername: selectedMentor.mentorUsername,
        },
      });
    }
    if (selectedCourse) {
      return buildShareMessage({
        report,
        scope: { kind: "course", courseId: selectedCourse.id },
      });
    }
    return buildShareMessage({ report, scope: { kind: "all" } });
  }, [report, selectedCourse, selectedMentor]);

  const shareToWhatsApp = (msg: string) => {
    if (!msg) return;
    if (msg.length > 5000) {
      toast.warning(
        "Report is large — WhatsApp may truncate. Use Copy and paste into a doc instead.",
      );
    }
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Glimpse"
        description="Per-cohort signals you can share with mentors in one click."
        actions={
          <>
            <DayPicker
              label="Idle"
              value={staleDays}
              onChange={setStaleDays}
              hint={
                <>
                  <p className="font-medium">Idle threshold</p>
                  <p className="mt-1">
                    A student is <b>Idle</b> if their last login was more than{" "}
                    <b>{staleDays} days</b> ago. Affects the &quot;Idle&quot;
                    stat and the &quot;Students idle ≥{staleDays}d&quot; list.
                    Never-signed-in students are counted separately.
                  </p>
                  <p className="text-muted-foreground mt-1">
                    Doesn&apos;t affect any submission counts.
                  </p>
                </>
              }
            />
            <DayPicker
              label="Recent"
              value={recentDays}
              onChange={setRecentDays}
              hint={
                <>
                  <p className="font-medium">Recent-activity window</p>
                  <p className="mt-1">
                    Only used to compute the per-mentor{" "}
                    <b>&quot;Active in last {recentDays}d&quot;</b> column —
                    i.e. how many of their mentees submitted anything in this
                    window.
                  </p>
                  <p className="text-muted-foreground mt-1">
                    Submission totals, evaluated/pending counts, &quot;submitted
                    ever&quot; and the assignment-wise table are <b>not</b>{" "}
                    filtered by this window.
                  </p>
                </>
              }
            />
            <Button
              variant="outline"
              onClick={() => reportQ.refetch()}
              disabled={reportQ.isFetching}
            >
              <RefreshCw className={reportQ.isFetching ? "animate-spin" : ""} />
              Refresh
            </Button>
          </>
        }
      />

      {reportQ.isLoading && (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="flex gap-2">
            <Skeleton className="h-8 w-28 rounded-full" />
            <Skeleton className="h-8 w-36 rounded-full" />
            <Skeleton className="h-8 w-32 rounded-full" />
          </div>
          <Skeleton className="h-14 w-full rounded-xl" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      )}

      {reportQ.isError && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/12 text-destructive flex items-start gap-2 rounded-xl border p-4 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {reportQ.error.message}
        </div>
      )}

      {report && courses.length === 0 && (
        <Card>
          <EmptyState
            icon={<Users />}
            title="No courses yet"
            description="Cohort signals appear here once you have a course with students."
          />
        </Card>
      )}

      {report && courses.length > 0 && (
        <>
          <PillRow
            options={[
              { value: ALL, label: "All courses", count: courses.length },
              ...courses.map((c) => ({
                value: c.id,
                label: c.title,
                count: c.studentsCount,
              })),
            ]}
            active={courseId}
            onChange={setCourseId}
          />

          <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">Generated</span>
              <span className="text-foreground font-medium">
                {dateTimeIST(report.generatedAt)}
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">
                Idle ≥ {report.staleDays}d
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">
                Recent {report.recentDays}d
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleCopy(scopedMessage)}
              >
                <Copy />
                Copy{" "}
                {selectedMentor ? "mentor" : selectedCourse ? "course" : "all"}
              </Button>
              <Button size="sm" onClick={() => shareToWhatsApp(scopedMessage)}>
                <MessageCircle />
                Share to WhatsApp
              </Button>
            </div>
          </Card>

          {selectedCourse ? (
            <CourseView
              course={selectedCourse}
              staleDays={report.staleDays}
              recentDays={report.recentDays}
              mentorKey={mentorKey}
              setMentorKey={setMentorKey}
              selectedMentor={selectedMentor}
              onCopyMentor={(m) =>
                handleCopy(
                  buildShareMessage({
                    report,
                    scope: {
                      kind: "mentor",
                      courseId: selectedCourse.id,
                      mentorUsername: m.mentorUsername,
                    },
                  }),
                )
              }
              onShareMentor={(m) =>
                shareToWhatsApp(
                  buildShareMessage({
                    report,
                    scope: {
                      kind: "mentor",
                      courseId: selectedCourse.id,
                      mentorUsername: m.mentorUsername,
                    },
                  }),
                )
              }
            />
          ) : (
            <AllCoursesView
              courses={courses}
              staleDays={report.staleDays}
              onCopyCourse={(c) =>
                handleCopy(
                  buildShareMessage({
                    report,
                    scope: { kind: "course", courseId: c.id },
                  }),
                )
              }
              onShareCourse={(c) =>
                shareToWhatsApp(
                  buildShareMessage({
                    report,
                    scope: { kind: "course", courseId: c.id },
                  }),
                )
              }
              onSelect={setCourseId}
            />
          )}
        </>
      )}
    </div>
  );
}

function PillRow({
  options,
  active,
  onChange,
}: {
  options: { value: string; label: string; count?: number }[];
  active: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="flex min-w-max items-center gap-2 pb-1">
        {options.map((o) => {
          const isActive = active === o.value;
          return (
            <Button
              key={o.value}
              type="button"
              size="sm"
              variant={isActive ? "default" : "outline"}
              aria-pressed={isActive}
              onClick={() => onChange(o.value)}
              className="rounded-full"
            >
              <span className="max-w-[180px] truncate">{o.label}</span>
              {typeof o.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[10px] font-semibold tabular-nums",
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {o.count}
                </span>
              )}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function DayPicker({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  hint?: React.ReactNode;
}) {
  return (
    <div className="bg-card border-input text-foreground focus-within:border-ring focus-within:ring-ring/50 inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium shadow-xs focus-within:ring-[3px]">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="number"
        min={1}
        max={365}
        value={value}
        aria-label={`${label} days`}
        onChange={(e) => {
          const n = parseInt(e.target.value);
          if (!isNaN(n) && n > 0 && n <= 365) onChange(n);
        }}
        className="w-12 bg-transparent text-center text-base tabular-nums outline-none sm:text-sm"
      />
      <span className="text-muted-foreground">d</span>
      {hint && (
        <Tooltip>
          <TooltipTrigger
            type="button"
            aria-label={`${label} info`}
            className="text-muted-foreground hover:text-foreground -mr-0.5 inline-flex h-5 w-5 cursor-help items-center justify-center"
          >
            <Info className="size-4" />
          </TooltipTrigger>
          <TooltipContent
            side="bottom"
            align="end"
            className="max-w-xs space-y-1 text-xs"
          >
            {hint}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

function AllCoursesView({
  courses,
  staleDays,
  onCopyCourse,
  onShareCourse,
  onSelect,
}: {
  courses: CourseReport[];
  staleDays: number;
  onCopyCourse: (c: CourseReport) => void;
  onShareCourse: (c: CourseReport) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {courses.map((course) => (
        <CourseSummaryCard
          key={course.id}
          course={course}
          staleDays={staleDays}
          onCopy={() => onCopyCourse(course)}
          onShare={() => onShareCourse(course)}
          onOpen={() => onSelect(course.id)}
        />
      ))}
    </div>
  );
}

function CourseSummaryCard({
  course,
  staleDays,
  onCopy,
  onShare,
  onOpen,
}: {
  course: CourseReport;
  staleDays: number;
  onCopy: () => void;
  onShare: () => void;
  onOpen: () => void;
}) {
  const submitterPct = course.studentsCount
    ? Math.round(
        (course.totals.studentsWhoSubmitted * 100) / course.studentsCount,
      )
    : 0;

  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-foreground truncate text-base font-semibold">
            {course.title}
            {!course.isPublished && (
              <Badge variant="muted" className="ml-2 align-middle">
                Draft
              </Badge>
            )}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {course.mentorsCount} mentor
            {course.mentorsCount === 1 ? "" : "s"} · {course.studentsCount}{" "}
            students · {course.assignmentsCount} assignments
          </p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <MiniStat
          label="Submitted ever"
          value={`${course.totals.studentsWhoSubmitted}/${course.studentsCount}`}
          sub={`${submitterPct}%`}
        />
        <MiniStat
          label="Pending review"
          value={String(course.totals.pending)}
          tone={course.totals.pending > 0 ? "warn" : undefined}
        />
        <MiniStat
          label={`Idle ≥${staleDays}d`}
          value={String(course.totals.idleStudents)}
          tone={course.totals.idleStudents > 0 ? "warn" : undefined}
        />
        <MiniStat
          label="Never signed in"
          value={String(course.totals.neverSignedIn)}
          tone={course.totals.neverSignedIn > 0 ? "danger" : undefined}
        />
      </div>

      {course.latestAssignment && (
        <p className="text-muted-foreground text-xs">
          Latest assignment ·{" "}
          <span className="text-foreground font-medium">
            {course.latestAssignment.title}
          </span>{" "}
          <span>({relativeIST(course.latestAssignment.createdAt)})</span>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Button variant="ghost" size="sm" onClick={onCopy}>
          <Copy />
          Copy
        </Button>
        <Button variant="ghost" size="sm" onClick={onShare}>
          <MessageCircle />
          Share
        </Button>
        <Button variant="outline" size="sm" onClick={onOpen}>
          <Users />
          Open
        </Button>
      </div>
    </Card>
  );
}

function CourseView({
  course,
  staleDays,
  recentDays,
  mentorKey,
  setMentorKey,
  selectedMentor,
  onCopyMentor,
  onShareMentor,
}: {
  course: CourseReport;
  staleDays: number;
  recentDays: number;
  mentorKey: string;
  setMentorKey: (v: string) => void;
  selectedMentor: MentorRow | null;
  onCopyMentor: (m: MentorRow) => void;
  onShareMentor: (m: MentorRow) => void;
}) {
  const totalEligible = course.studentsCount;
  const submitterPct = totalEligible
    ? Math.round((course.totals.studentsWhoSubmitted * 100) / totalEligible)
    : 0;
  const evalPct = course.totals.submissions
    ? Math.round((course.totals.evaluated * 100) / course.totals.submissions)
    : 0;

  const mentorOptions = useMemo(
    () => [
      { value: ALL, label: "All mentors", count: course.mentorRows.length },
      ...course.mentorRows.map((m) => ({
        value: m.mentorUsername ?? UNASSIGNED,
        label: mentorDisplay(m),
        count: m.mentees,
      })),
    ],
    [course.mentorRows],
  );

  return (
    <div className="flex flex-col gap-6">
      <Card className="overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b p-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-foreground truncate text-base font-semibold">
              {course.title}
              {!course.isPublished && (
                <Badge variant="muted" className="ml-2 align-middle">
                  Draft
                </Badge>
              )}
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs">
              {course.mentorsCount} mentor
              {course.mentorsCount === 1 ? "" : "s"} · {course.studentsCount}{" "}
              students · {course.classesCount} classes ·{" "}
              {course.assignmentsCount} assignments
              {course.latestClass && (
                <>
                  {" · "}
                  Last class {relativeIST(course.latestClass.createdAt)}
                </>
              )}
            </p>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3 border-b p-4 sm:grid-cols-5 sm:p-5">
          <Stat
            label="Submitted ever"
            value={`${course.totals.studentsWhoSubmitted}/${totalEligible}`}
            sub={`${submitterPct}%`}
          />
          <Stat
            label="Submissions evaluated"
            value={`${course.totals.evaluated}/${course.totals.submissions}`}
            sub={`${evalPct}%`}
          />
          <Stat
            label={`Idle ≥ ${staleDays}d`}
            value={String(course.totals.idleStudents)}
            tone={course.totals.idleStudents > 0 ? "warn" : undefined}
          />
          <Stat
            label="Never signed in"
            value={String(course.totals.neverSignedIn)}
            tone={course.totals.neverSignedIn > 0 ? "danger" : undefined}
          />
          <Stat
            label="Attendance pending"
            value={String(course.totals.classesPendingAttendance)}
            sub={
              course.totals.classesPendingAttendance > 0
                ? `${course.totals.classesPendingAttendance} of ${course.classesCount} classes`
                : "all uploaded"
            }
            tone={
              course.totals.classesPendingAttendance > 0 ? "warn" : undefined
            }
          />
        </div>

        {course.classesPendingAttendance.length > 0 && (
          <div className="border-b px-4 py-3 sm:px-5">
            <div className="text-muted-foreground mb-2 text-xs font-medium">
              Classes missing attendance upload
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {course.classesPendingAttendance.map((cl) => (
                <li key={cl.id}>
                  <Badge variant="warning" className="rounded-full px-2.5 py-1">
                    <span>{cl.title}</span>
                    <span className="font-normal opacity-80">
                      · {relativeIST(cl.createdAt)}
                    </span>
                  </Badge>
                </li>
              ))}
              {course.totals.classesPendingAttendance >
                course.classesPendingAttendance.length && (
                <li className="text-muted-foreground inline-flex items-center text-xs">
                  +{" "}
                  {course.totals.classesPendingAttendance -
                    course.classesPendingAttendance.length}{" "}
                  more
                </li>
              )}
            </ul>
          </div>
        )}

        <div className="border-b px-4 py-3 sm:px-5">
          <PillRow
            options={mentorOptions}
            active={mentorKey}
            onChange={setMentorKey}
          />
        </div>

        {selectedMentor ? (
          <MentorPanel
            course={course}
            mentor={selectedMentor}
            staleDays={staleDays}
            recentDays={recentDays}
            onCopy={() => onCopyMentor(selectedMentor)}
            onShare={() => onShareMentor(selectedMentor)}
          />
        ) : (
          <MentorTable
            course={course}
            staleDays={staleDays}
            recentDays={recentDays}
            onPickMentor={(m) => setMentorKey(m.mentorUsername ?? UNASSIGNED)}
          />
        )}
      </Card>

      {!selectedMentor && (
        <AssignmentsCard
          rows={course.assignmentRows}
          totalEligible={totalEligible}
        />
      )}
    </div>
  );
}

function MentorTable({
  course,
  staleDays,
  recentDays,
  onPickMentor,
}: {
  course: CourseReport;
  staleDays: number;
  recentDays: number;
  onPickMentor: (m: MentorRow) => void;
}) {
  return (
    <div>
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            <Th>Mentor</Th>
            <Th align="right">Mentees</Th>
            <Th align="right">Subs</Th>
            <Th align="right">Evaluated</Th>
            <Th align="right">Pending</Th>
            <Th align="right">Never in</Th>
            <Th align="right">Idle ≥{staleDays}d</Th>
            <Th align="right">Never submitted</Th>
            <Th align="right">Recent {recentDays}d</Th>
            <Th>Last submission</Th>
          </TableRow>
        </TableHeader>
        <TableBody>
          {course.mentorRows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={10}
                className="text-muted-foreground py-6 text-center text-sm"
              >
                No students enrolled yet.
              </TableCell>
            </TableRow>
          )}
          {course.mentorRows.map((m) => (
            <TableRow
              key={m.mentorUsername ?? "unassigned"}
              onClick={() => onPickMentor(m)}
              className="cursor-pointer"
            >
              <TableCell className="font-medium">
                {m.mentorUsername ? (
                  <div className="flex flex-col">
                    <span className="text-foreground">
                      {m.mentorName ?? m.mentorUsername}
                    </span>
                    <span className="text-muted-foreground text-xs font-normal">
                      @{m.mentorUsername}
                    </span>
                  </div>
                ) : (
                  <span className="text-muted-foreground font-normal">
                    Unassigned
                  </span>
                )}
              </TableCell>
              <Td align="right">{m.mentees}</Td>
              <Td align="right">{m.totalSubs}</Td>
              <Td align="right">{m.evaluated}</Td>
              <Td align="right" tone={m.pending > 0 ? "warn" : undefined}>
                {m.pending}
              </Td>
              <Td
                align="right"
                tone={m.neverSignedIn > 0 ? "danger" : undefined}
              >
                {m.neverSignedIn}
              </Td>
              <Td align="right" tone={m.idle > 0 ? "warn" : undefined}>
                {m.idle}
              </Td>
              <Td
                align="right"
                tone={m.neverSubmitted > 0 ? "warn" : undefined}
              >
                {m.neverSubmitted}
              </Td>
              <Td align="right">{m.recentSubmitters}</Td>
              <Td>{relativeIST(m.lastSubmission)}</Td>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function MentorPanel({
  course,
  mentor,
  staleDays,
  recentDays,
  onCopy,
  onShare,
}: {
  course: CourseReport;
  mentor: MentorRow;
  staleDays: number;
  recentDays: number;
  onCopy: () => void;
  onShare: () => void;
}) {
  const own = (username: string | null) => username === mentor.mentorUsername;
  const seenInThisRow = new Set<string>();

  const neverSignedInMine = course.neverSignedInList.filter((p) =>
    own(p.mentor),
  );
  neverSignedInMine.forEach((p) => seenInThisRow.add(p.username));

  const neverSubmittedMine = course.neverSubmittedList.filter(
    (p) => own(p.mentor) && !seenInThisRow.has(p.username),
  );
  neverSubmittedMine.forEach((p) => seenInThisRow.add(p.username));

  const idleMine = course.idleList.filter(
    (p) => own(p.mentor) && !seenInThisRow.has(p.username),
  );

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-foreground text-base font-semibold">
            {mentor.mentorName ?? mentor.mentorUsername ?? "Unassigned"}
          </h3>
          {mentor.mentorUsername && (
            <div className="text-muted-foreground text-xs">
              @{mentor.mentorUsername}
              {mentor.mentorMobile && <> · {mentor.mentorMobile}</>}
            </div>
          )}
          <p className="text-muted-foreground mt-0.5 text-xs">
            {mentor.mentees} mentees · {mentor.recentSubmitters} active in last{" "}
            {recentDays}d · avg {mentor.avgSubs.toFixed(1)} submissions/mentee
            {mentor.lastSubmission && (
              <> · last submission {relativeIST(mentor.lastSubmission)}</>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onCopy}>
            <Copy />
            Copy
          </Button>
          <Button variant="outline" size="sm" onClick={onShare}>
            <MessageCircle />
            Share
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Mentees" value={String(mentor.mentees)} />
        <Stat
          label="Never signed in"
          value={String(mentor.neverSignedIn)}
          tone={mentor.neverSignedIn > 0 ? "danger" : undefined}
        />
        <Stat
          label={`Idle ≥${staleDays}d`}
          value={String(mentor.idle)}
          tone={mentor.idle > 0 ? "warn" : undefined}
        />
        <Stat
          label="Never submitted"
          value={String(mentor.neverSubmitted)}
          tone={mentor.neverSubmitted > 0 ? "warn" : undefined}
        />
      </div>

      {neverSignedInMine.length > 0 && (
        <RiskGroup
          title="Never signed in"
          icon={<AlertTriangle className="text-destructive size-4" />}
          rows={neverSignedInMine.map((p) => ({
            name: p.name,
            username: p.username,
            extra: p.email ?? "—",
          }))}
          extraLabel="Email"
        />
      )}
      {neverSubmittedMine.length > 0 && (
        <RiskGroup
          title="Never submitted any assignment"
          icon={<AlertTriangle className="text-warning size-4" />}
          rows={neverSubmittedMine.map((p) => ({
            name: p.name,
            username: p.username,
            extra: p.lastSeen
              ? `last seen ${relativeIST(p.lastSeen)}`
              : "never signed in",
          }))}
          extraLabel="Last seen"
        />
      )}
      {idleMine.length > 0 && (
        <RiskGroup
          title={`Idle ≥ ${staleDays} days`}
          icon={<AlertTriangle className="text-warning size-4" />}
          rows={idleMine.map((p) => ({
            name: p.name,
            username: p.username,
            extra: p.lastSeen ? relativeIST(p.lastSeen) : "—",
          }))}
          extraLabel="Last seen"
        />
      )}

      {neverSignedInMine.length === 0 &&
        neverSubmittedMine.length === 0 &&
        idleMine.length === 0 && (
          <div className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
            All mentees in this cohort are active. Nothing to flag.
          </div>
        )}
    </div>
  );
}

function RiskGroup({
  title,
  icon,
  rows,
  extraLabel,
  pageSize = 10,
}: {
  title: string;
  icon: React.ReactNode;
  rows: { name: string | null; username: string; extra: string }[];
  extraLabel: string;
  pageSize?: number;
}) {
  const [page, setPage] = useState(0);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const slice = rows.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const start = safePage * pageSize + 1;
  const end = Math.min(rows.length, (safePage + 1) * pageSize);

  return (
    <div>
      <h4 className="text-foreground mb-2 inline-flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
        <Badge variant="muted" className="tabular-nums">
          {rows.length}
        </Badge>
      </h4>
      <div className="overflow-hidden rounded-lg border">
        <div>
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <Th>Name</Th>
                <Th>Username</Th>
                <Th>{extraLabel}</Th>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slice.map((r) => (
                <TableRow key={r.username}>
                  <TableCell>{r.name ?? "—"}</TableCell>
                  <TableCell>
                    <UserLink
                      username={r.username}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      @{r.username}
                    </UserLink>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {r.extra}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {rows.length > pageSize && (
          <div className="text-muted-foreground flex items-center justify-between border-t px-3 py-2 text-xs">
            <span className="tabular-nums">
              {start}–{end} of {rows.length}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="h-7 px-2 text-xs"
              >
                Previous
              </Button>
              <span className="tabular-nums">
                {safePage + 1} / {pageCount}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                disabled={safePage >= pageCount - 1}
                className="h-7 px-2 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AssignmentsCard({
  rows,
  totalEligible,
}: {
  rows: AssignmentRow[];
  totalEligible: number;
}) {
  return (
    <Card className="overflow-hidden">
      <h2 className="border-b p-4 text-base font-semibold sm:px-5">
        Submissions by assignment
      </h2>
      <div>
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <Th>Assignment</Th>
              <Th>Posted</Th>
              <Th>Due</Th>
              <Th align="right">Submitted</Th>
              <Th align="right">Evaluated</Th>
              <Th align="right">Pending</Th>
              <Th align="right">Not submitted</Th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-muted-foreground py-6 text-center text-sm"
                >
                  No assignments posted yet.
                </TableCell>
              </TableRow>
            )}
            {rows.map((a) => {
              const subPct = totalEligible
                ? Math.round((a.submitted * 100) / totalEligible)
                : 0;
              const evPct = a.totalSubs
                ? Math.round((a.evaluated * 100) / a.totalSubs)
                : 0;
              return (
                <TableRow key={a.id}>
                  <TableCell className="max-w-[260px] truncate font-medium">
                    {a.title}
                  </TableCell>
                  <Td>{shortIST(a.postedAt)}</Td>
                  <Td tone={a.overdue ? "danger" : undefined}>
                    {a.dueDate ? shortIST(a.dueDate) : "—"}
                    {a.overdue ? " · overdue" : ""}
                  </Td>
                  <Td align="right">
                    <span className="tabular-nums">
                      {a.submitted}/{a.totalEligible}
                    </span>
                    <span className="text-muted-foreground ml-1">
                      ({subPct}%)
                    </span>
                  </Td>
                  <Td align="right">
                    <span className="tabular-nums">
                      {a.evaluated}/{a.totalSubs}
                    </span>
                    <span className="text-muted-foreground ml-1">
                      ({evPct}%)
                    </span>
                  </Td>
                  <Td align="right" tone={a.pending > 0 ? "warn" : undefined}>
                    {a.pending}
                  </Td>
                  <Td
                    align="right"
                    tone={a.notSubmitted > 0 ? "warn" : undefined}
                  >
                    {a.notSubmitted}
                  </Td>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "warn" | "danger";
}) {
  const toneCls =
    tone === "danger"
      ? "text-destructive"
      : tone === "warn"
        ? "text-warning"
        : "text-foreground";
  return (
    <div className="rounded-lg border p-3">
      <div className="text-muted-foreground text-xs font-medium">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${toneCls}`}>
        {value}
      </div>
      {sub && <div className="text-muted-foreground mt-0.5 text-xs">{sub}</div>}
    </div>
  );
}

function MiniStat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "warn" | "danger";
}) {
  const toneCls =
    tone === "danger"
      ? "text-destructive"
      : tone === "warn"
        ? "text-warning"
        : "text-foreground";
  return (
    <div className="rounded-lg border px-3 py-2.5">
      <div className="text-muted-foreground text-xs font-medium">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${toneCls}`}>
        {value}
      </div>
      {sub && <div className="text-muted-foreground text-xs">{sub}</div>}
    </div>
  );
}

function Th({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <TableHead className={`text-xs ${align === "right" ? "text-right" : ""}`}>
      {children}
    </TableHead>
  );
}

function Td({
  children,
  align,
  tone,
}: {
  children: React.ReactNode;
  align?: "right";
  tone?: "warn" | "danger";
}) {
  const toneCls =
    tone === "danger"
      ? "text-destructive font-medium"
      : tone === "warn"
        ? "text-warning font-medium"
        : "";
  return (
    <TableCell
      className={`${align === "right" ? "text-right tabular-nums" : ""} ${toneCls}`}
    >
      {children}
    </TableCell>
  );
}
