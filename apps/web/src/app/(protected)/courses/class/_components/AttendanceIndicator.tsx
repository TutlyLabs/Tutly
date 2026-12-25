"use client";

import { useState, useRef } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import {
  FaUsers,
  FaCheckCircle,
  FaTimesCircle,
  FaSearch,
  FaMinusCircle,
} from "react-icons/fa";
import { ArrowUpDown } from "lucide-react";

import { ListSkeleton } from "@/components/loader/Skeletons";
import { Pagination } from "@/components/table/Pagination";
import { UserLink } from "@/components/UserLink";
import { useOpenProfile } from "@/lib/profile-path";
import { api } from "@/trpc/react";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import { Badge } from "@tutly/ui/badge";
import { ScrollArea } from "@tutly/ui/scroll-area";
import { Separator } from "@tutly/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@tutly/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { Input } from "@tutly/ui/input";
import { useDebounce } from "@tutly/hooks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";

type Student =
  RouterOutputs["attendances"]["listClassAttendance"]["items"][number];
type ListInput = RouterInputs["attendances"]["listClassAttendance"];

interface AttendanceIndicatorProps {
  classId: string;
  summary?: RouterOutputs["attendances"]["getClassAttendanceSummary"];
}

function StudentList({
  emptyMessage,
  card,
  ...input
}: Pick<ListInput, "classId" | "filter" | "sort" | "search"> & {
  emptyMessage: string;
  card?: Omit<React.ComponentProps<typeof StudentCard>, "student">;
}) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const { data, isLoading } = api.attendances.listClassAttendance.useQuery(
    { ...input, page, limit },
    { placeholderData: keepPreviousData },
  );

  if (isLoading) return <ListSkeleton rows={5} />;
  if (!data?.total) {
    return (
      <p className="text-muted-foreground text-center text-sm">
        {input.search ? "No students found" : emptyMessage}
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {data.items.map((student) => (
        <StudentCard
          key={student.username}
          student={student}
          showStatus
          variant={student.id === null ? "red" : "default"}
          {...card}
        />
      ))}
      {data.totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={data.totalPages}
          pageSize={limit}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setLimit(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}

function StudentCard({
  student,
  showDuration = true,
  showStatus = false,
  variant = "default",
}: {
  student: Student;
  showDuration?: boolean;
  showStatus?: boolean;
  variant?: "default" | "orange" | "red";
}) {
  const isAttendanceData = student.id !== null;
  const { mentorUsername } = student;

  const getBackgroundColor = () => {
    if (variant === "orange") return "bg-orange-500/5";
    if (variant === "red") return "bg-red-500/5";
    if (showStatus && isAttendanceData) {
      if (student.attended) {
        return "bg-emerald-500/5";
      } else if (student.attendedDuration && student.attendedDuration > 0) {
        return "bg-orange-500/5"; // Has duration but didn't meet criteria
      } else {
        return "bg-red-500/5"; // No duration at all
      }
    }
    if (isAttendanceData) {
      return student.attended ? "bg-emerald-500/5" : "bg-red-500/5";
    }
    return "bg-red-500/5"; // Not attended students
  };

  const openProfile = useOpenProfile();

  return (
    <UserLink
      username={student.username}
      target="_blank"
      className={`hover:bg-accent flex items-center gap-3 rounded-lg border p-2 transition-colors ${getBackgroundColor()}`}
    >
      <Avatar className="h-8 w-8 flex-shrink-0">
        <AvatarImage src={student.image || ""} />
        <AvatarFallback className="text-xs">
          {(student.name || student.username)
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <div className="max-w-[320px] flex-1">
        <p className="truncate text-sm font-medium">
          {student.name || student.username}
        </p>
        <div className="flex gap-2">
          <p className="text-muted-foreground truncate text-xs leading-tight">
            @{student.username}
          </p>
          {mentorUsername && (
            <button
              className="text-muted-foreground hover:text-primary truncate text-xs leading-tight"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openProfile(mentorUsername);
              }}
            >
              | Mentor: @{mentorUsername}
            </button>
          )}
        </div>
      </div>
      <div className="mr-2 ml-auto flex flex-shrink-0 items-center gap-2">
        {showDuration && isAttendanceData && student.attendedDuration && (
          <Badge variant="outline" className="text-xs">
            {student.attendedDuration}m
          </Badge>
        )}
        {showStatus && isAttendanceData ? (
          student.attended ? (
            <FaCheckCircle className="h-4 w-4 text-emerald-600" />
          ) : student.attendedDuration && student.attendedDuration > 0 ? (
            <FaMinusCircle className="h-4 w-4 text-orange-600" />
          ) : (
            <FaTimesCircle className="h-4 w-4 text-red-600" />
          )
        ) : variant === "orange" ? (
          <FaMinusCircle className="h-4 w-4 text-orange-600" />
        ) : variant === "red" ? (
          <FaTimesCircle className="h-4 w-4 text-red-600" />
        ) : null}
      </div>
    </UserLink>
  );
}

export default function AttendanceIndicator({
  classId,
  summary,
}: AttendanceIndicatorProps) {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] =
    useState<NonNullable<ListInput["sort"]>>("duration");
  const search = useDebounce(searchQuery.trim(), 300) || undefined;
  const { data: matches } = api.attendances.getClassAttendanceSummary.useQuery(
    { classId, search },
    { enabled: isPopoverOpen, placeholderData: keepPreviousData },
  );
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Improved hover handlers with delay
  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setIsPopoverOpen(true);
    }, 200);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setIsPopoverOpen(false);
    }, 300);
  };

  const cancelClose = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
  };

  // No attendance data yet - don't render anything (handled in Class.tsx now)
  if (!summary || summary.recorded === 0) {
    return null;
  }

  const percent = (count: number, total: number) =>
    total > 0 ? Math.round((count / total) * 100) : 0;
  const {
    recorded: attendedCount,
    enrolled: totalEnrolledStudents,
    present,
    below,
    missing,
  } = summary;
  const attendedPercentage = percent(attendedCount, totalEnrolledStudents);
  const presentPercentage = percent(present, attendedCount);
  const belowCriteriaPercentage = percent(below, attendedCount);
  const notAttendedPercentage = percent(missing, totalEnrolledStudents);
  const counts = matches ?? summary;
  const listKey = `${classId}-${search}-${sortBy}`;
  const listProps = { classId, search, sort: sortBy };

  return (
    <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
      <PopoverTrigger asChild>
        <div
          className="flex cursor-pointer items-center gap-2"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge
                  variant="outline"
                  className="bg-primary/10 text-primary border-primary/30 hover:bg-primary/15 flex items-center gap-2"
                >
                  <FaUsers className="h-3 w-3" />
                  <span className="text-[10px] font-medium">
                    {attendedCount}/{totalEnrolledStudents} Attended (
                    {attendedPercentage}%)
                  </span>
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs">
                  Students who attended (with any duration) out of total
                  enrolled students
                </p>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Badge
                  variant="outline"
                  className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                >
                  <FaCheckCircle className="h-3 w-3" />
                  <span className="text-[10px] font-medium">
                    {present}/{attendedCount} Present ({presentPercentage}%)
                  </span>
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs">
                  Students who met the minimum attendance criteria out of those
                  who attended
                </p>
              </TooltipContent>
            </Tooltip>

            {below > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge
                    variant="outline"
                    className="flex items-center gap-1.5 bg-orange-500/10 text-orange-700 hover:bg-orange-500/20 dark:text-orange-400"
                  >
                    <FaMinusCircle className="h-3 w-3" />
                    <span className="text-[10px] font-medium">
                      {below}/{attendedCount} Below Criteria (
                      {belowCriteriaPercentage}%)
                    </span>
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs">
                    Students who attended but didn&apos;t meet the minimum
                    duration criteria
                  </p>
                </TooltipContent>
              </Tooltip>
            )}

            {missing > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge
                    variant="outline"
                    className="flex items-center gap-1.5 bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-400"
                  >
                    <FaTimesCircle className="h-3 w-3" />
                    <span className="text-[10px] font-medium">
                      {missing}/{totalEnrolledStudents} Not Attended (
                      {notAttendedPercentage}%)
                    </span>
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p className="text-xs">
                    Enrolled students who didn&apos;t attend the class at all
                  </p>
                </TooltipContent>
              </Tooltip>
            )}
          </TooltipProvider>
        </div>
      </PopoverTrigger>
      <PopoverContent
        className="w-[550px] p-0"
        align="start"
        onMouseEnter={cancelClose}
        onMouseLeave={handleMouseLeave}
      >
        <Tabs defaultValue="all" className="w-full">
          <div className="p-4 pb-2">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Class Attendance Details
              </h3>
              <Badge variant="secondary" className="text-xs">
                {attendedCount}/{totalEnrolledStudents} Attended (
                {attendedPercentage}%)
              </Badge>
            </div>

            {/* Search Input */}
            <div className="mb-3 flex items-center gap-2">
              <div className="relative flex-1">
                <FaSearch className="text-muted-foreground absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2" />
                <Input
                  type="text"
                  placeholder="Search students..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-9 text-sm"
                />
              </div>
              <Select
                value={sortBy}
                onValueChange={(value: any) => setSortBy(value)}
              >
                <SelectTrigger className="h-9 w-[180px] text-xs">
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Name</SelectItem>
                  <SelectItem value="username">Roll Number</SelectItem>
                  <SelectItem value="duration">Duration</SelectItem>
                  <SelectItem value="mentor">Mentor</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <TabsList className="bg-muted/40 inline-flex h-9 w-full items-center gap-1 overflow-x-auto rounded-lg p-1">
              <TabsTrigger value="all" className="text-xs">
                All ({counts.total})
              </TabsTrigger>
              <TabsTrigger value="present" className="text-xs">
                Attended ({counts.attended})
              </TabsTrigger>
              <TabsTrigger value="below-criteria" className="text-xs">
                Below Criteria ({counts.below})
              </TabsTrigger>
              <TabsTrigger value="not-attended" className="text-xs">
                Not Attended ({counts.missing})
              </TabsTrigger>
            </TabsList>
          </div>

          <Separator />

          <ScrollArea className="h-[400px]">
            <TabsContent value="all" className="mt-0 p-4">
              <StudentList
                key={listKey}
                {...listProps}
                filter="all"
                emptyMessage="No attendance data"
              />
            </TabsContent>
            <TabsContent value="present" className="mt-0 p-4">
              <StudentList
                key={listKey}
                {...listProps}
                filter="attended"
                emptyMessage="No students present"
              />
            </TabsContent>
            <TabsContent value="below-criteria" className="mt-0 p-4">
              <StudentList
                key={listKey}
                {...listProps}
                filter="below"
                emptyMessage="No students below attendance criteria"
                card={{ showStatus: false, variant: "orange" }}
              />
            </TabsContent>
            <TabsContent value="not-attended" className="mt-0 p-4">
              <StudentList
                key={listKey}
                {...listProps}
                filter="missing"
                emptyMessage="All students attended for some duration"
                card={{ showDuration: false, showStatus: false }}
              />
            </TabsContent>
          </ScrollArea>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
