"use client";

import { Star, Trophy } from "lucide-react";
import { api } from "@/trpc/react";
import { Card } from "@tutly/ui/card";
import { Skeleton } from "@tutly/ui/skeleton";

import CalendarHeatmap from "./heatmap";
import { Radialchart } from "./radialchart";
import { StudentBarchart } from "./studentBarchart";

function StudentStats({
  courseId,
  studentUsername,
}: {
  courseId: string;
  studentUsername?: string;
}) {
  const { data: studentData, isLoading: studentDataLoading } =
    api.statistics.studentBarchartData.useQuery({
      courseId,
      studentUsername: studentUsername || undefined,
    });

  const { data: attendanceData, isLoading: attendanceDataLoading } =
    api.statistics.studentHeatmapData.useQuery({
      courseId,
      studentUsername: studentUsername || undefined,
    });

  if (
    studentDataLoading ||
    attendanceDataLoading ||
    !studentData ||
    !attendanceData
  ) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-[300px] w-full rounded-xl" />
          <Skeleton className="h-[300px] w-full rounded-xl" />
          <Skeleton className="h-[300px] w-full rounded-xl" />
        </div>
        <Skeleton className="h-[280px] w-full rounded-xl" />
      </div>
    );
  }

  const typedAttendanceData = attendanceData;

  const attendancePercentage =
    typedAttendanceData.classes.length > 0
      ? (
          (typedAttendanceData.attendanceDates.length * 100) /
          typedAttendanceData.classes.length
        ).toFixed(2)
      : "0";

  function isDateInCurrentWeek(dateString: string) {
    const inputDate = new Date(dateString);
    const today = new Date();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - today.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    return inputDate >= startOfWeek && inputDate <= endOfWeek;
  }

  const thisWeekAttended = typedAttendanceData.attendanceDates.filter(
    (date: string) => isDateInCurrentWeek(date),
  ).length;
  const thisWeekClasses = typedAttendanceData.classes.filter((date: string) =>
    isDateInCurrentWeek(date),
  ).length;
  const uptoLastWeek =
    typedAttendanceData.classes.length - thisWeekClasses == 0
      ? 0
      : (
          ((typedAttendanceData.attendanceDates.length - thisWeekAttended) *
            100) /
          (typedAttendanceData.classes.length - thisWeekClasses)
        ).toFixed(2);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Radialchart
          data={attendancePercentage}
          thisWeek={Number(attendancePercentage) - Number(uptoLastWeek)}
        />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-1">
          <Card className="flex flex-col justify-between gap-3 p-4 sm:p-5">
            <div className="bg-warning/12 text-warning grid size-9 place-items-center rounded-lg">
              <Trophy className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums">—</p>
              <p className="text-muted-foreground text-sm">Rank</p>
            </div>
          </Card>
          <Card className="flex flex-col justify-between gap-3 p-4 sm:p-5">
            <div className="bg-primary/10 text-primary grid size-9 place-items-center rounded-lg">
              <Star className="size-5" />
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums">
                {studentData.totalPoints ?? 0}
              </p>
              <p className="text-muted-foreground text-sm">
                Score across {studentData.evaluated ?? 0} evaluated assignments
              </p>
            </div>
          </Card>
        </div>
        <div className="md:col-span-2 lg:col-span-1">
          <StudentBarchart
            data={[
              studentData.evaluated,
              studentData.unreviewed,
              studentData.unsubmitted,
            ]}
          />
        </div>
      </div>
      <CalendarHeatmap
        classes={typedAttendanceData.classes}
        data={typedAttendanceData.attendanceDates}
        classesNoAttendance={typedAttendanceData.classesNoAttendance}
        attendanceDetails={typedAttendanceData.attendanceDetails}
        classDetails={typedAttendanceData.classDetails}
        courseId={courseId}
      />
    </div>
  );
}

export default StudentStats;
