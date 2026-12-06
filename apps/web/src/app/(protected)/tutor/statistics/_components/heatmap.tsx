import {
  eachDayOfInterval,
  endOfYear,
  format,
  getDay,
  isSameDay,
  startOfToday,
  startOfYear,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";

interface CalendarHeatmapProps {
  classes: string[];
  data: string[];
  classesNoAttendance?: string[];
  attendanceDetails?: Record<
    string,
    { duration: number | null; classId: string; title: string }
  >;
  classDetails?: Record<string, { classId: string; title: string }>;
  courseId: string;
}

const CalendarHeatmap: React.FC<CalendarHeatmapProps> = ({
  classes,
  data,
  classesNoAttendance = [],
  attendanceDetails = {},
  classDetails = {},
  courseId,
}) => {
  const [currentYear, setCurrentYear] = useState(startOfToday().getFullYear());
  const [openPopover, setOpenPopover] = useState<string | null>(null);

  const generateDatesForYear = (year: number) => {
    const startOfYearDate = startOfYear(new Date(year, 0, 1));
    const endOfYearDate = endOfYear(new Date(year, 0, 1));
    const allDays = eachDayOfInterval({
      start: startOfYearDate,
      end: endOfYearDate,
    }).map((date) => {
      const dateStr = format(date, "yyyy-MM-dd");
      return {
        date,
        isPresent: data.includes(dateStr),
        isInClass: classes.includes(dateStr),
        isNoAttendance: classesNoAttendance.includes(dateStr),
      };
    });
    const paddingDays = getDay(startOfYearDate);
    const paddedDays = [...Array(paddingDays).fill(null), ...allDays];

    return paddedDays;
  };

  const days = generateDatesForYear(currentYear);

  const handlePreviousYear = () => setCurrentYear(currentYear - 1);
  const handleNextYear = () => setCurrentYear(currentYear + 1);

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const getCellColor = (
    isPresent: boolean,
    isInClass: boolean,
    isNoAttendance: boolean,
  ) => {
    if (isNoAttendance) return "bg-muted-foreground/40";
    if (!isInClass) return "bg-muted";
    return isPresent ? "bg-success" : "bg-destructive";
  };

  return (
    <Card className="flex flex-col p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold">Attendance heatmap</h2>
          <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1">
              <div className="bg-success size-2.5 rounded-sm" />
              Present
            </div>
            <div className="flex items-center gap-1">
              <div className="bg-destructive size-2.5 rounded-sm" />
              Absent
            </div>
            <div className="flex items-center gap-1">
              <div className="bg-muted-foreground/40 size-2.5 rounded-sm" />
              Not marked
            </div>
            <div className="flex items-center gap-1">
              <div className="bg-muted size-2.5 rounded-sm" />
              No class
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-sm font-medium tabular-nums">{currentYear}</div>
          <Button
            onClick={handlePreviousYear}
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Previous year"
          >
            <ChevronLeft />
          </Button>
          <Button
            onClick={handleNextYear}
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Next year"
            disabled={currentYear === startOfToday().getFullYear()}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <div className="relative my-2 w-full min-w-[820px]">
          <div className="ms-14 mb-2 grid grid-cols-12 gap-1">
            {months.map((month) => (
              <div
                key={month}
                className="text-muted-foreground text-xs font-medium"
              >
                {month}
              </div>
            ))}
          </div>

          <div className="grid grid-flow-col grid-rows-7">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div
                key={day}
                className="text-muted-foreground w-14 text-xs font-medium"
              >
                {day}
              </div>
            ))}

            {days.map((dateInfo, index) => {
              if (!dateInfo) {
                return <div key={`empty-${index}`} className="h-3.5 w-3.5" />;
              }

              const { date, isPresent, isInClass, isNoAttendance } = dateInfo;
              const cellColor = getCellColor(
                isPresent,
                isInClass,
                isNoAttendance,
              );
              const dateStr = format(date, "yyyy-MM-dd");
              const attendanceInfo = attendanceDetails[dateStr];
              const classInfo = classDetails[dateStr];

              if (!classInfo && !isInClass && !isNoAttendance) {
                return (
                  <div
                    key={dateStr}
                    className={`h-3.5 w-3.5 rounded-sm ${cellColor}`}
                  />
                );
              }

              return (
                <Popover
                  key={dateStr}
                  open={openPopover === dateStr}
                  onOpenChange={(open) => setOpenPopover(open ? dateStr : null)}
                >
                  <PopoverTrigger asChild>
                    <div
                      className={`h-3.5 w-3.5 cursor-pointer rounded-sm ${cellColor} transition-opacity hover:opacity-70`}
                      onMouseEnter={() => setOpenPopover(dateStr)}
                      onMouseLeave={() => setOpenPopover(null)}
                    />
                  </PopoverTrigger>
                  <PopoverContent
                    className="max-w-fit min-w-[130px] p-2"
                    side="top"
                    align="center"
                    onMouseEnter={() => setOpenPopover(dateStr)}
                    onMouseLeave={() => setOpenPopover(null)}
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-semibold">
                        {format(date, "MMM dd, yyyy")}
                      </div>
                      {classInfo && (
                        <div className="flex gap-2 text-xs">
                          <span className="text-muted-foreground">Class</span>

                          <Link
                            href={`/courses/class?id=${courseId}&classId=${classInfo.classId}`}
                            target="_blank"
                            className="text-primary block truncate text-xs underline-offset-4 hover:underline"
                          >
                            {classInfo.title}
                          </Link>
                        </div>
                      )}
                      <div className="text-xs">
                        <span className="text-muted-foreground">Status </span>
                        <span
                          className={
                            isNoAttendance
                              ? "text-muted-foreground font-medium"
                              : isInClass
                                ? isPresent
                                  ? "text-success font-medium"
                                  : "text-destructive font-medium"
                                : "text-muted-foreground font-medium"
                          }
                        >
                          {isNoAttendance
                            ? "Not marked"
                            : isInClass
                              ? isPresent
                                ? "Present"
                                : "Absent"
                              : "No class"}
                        </span>
                      </div>
                      {attendanceInfo?.duration && (
                        <div className="text-muted-foreground text-xs">
                          Duration: {attendanceInfo.duration} min
                        </div>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
};

export default CalendarHeatmap;
