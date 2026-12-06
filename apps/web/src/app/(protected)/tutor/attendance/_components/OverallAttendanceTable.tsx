"use client";

import { ArrowUpDown, ClipboardList, Search } from "lucide-react";
import { useState } from "react";
import Image from "next/image";
import { UserLink } from "@/components/UserLink";
import type { RouterOutputs } from "@/trpc/react";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { cn } from "@tutly/utils";

type StudentAttendance =
  RouterOutputs["attendances"]["getAttendanceOfAllStudents"][number];

type SortKey = keyof StudentAttendance;

interface OverallAttendanceTableProps {
  studentsAttendance: StudentAttendance[];
}

const OverallAttendanceTable = ({
  studentsAttendance,
}: OverallAttendanceTableProps) => {
  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredData = studentsAttendance.filter((item) =>
    Object.values(item).some((value) =>
      String(value).toLowerCase().includes(searchQuery.toLowerCase()),
    ),
  );

  const sortedData = [...filteredData].sort((a, b) => {
    if (sortConfig === null) return 0;
    const aValue = a[sortConfig.key];
    const bValue = b[sortConfig.key];
    if (
      aValue === null ||
      bValue === null ||
      aValue === undefined ||
      bValue === undefined
    )
      return 0;
    if (aValue < bValue) {
      return sortConfig.direction === "asc" ? -1 : 1;
    }
    if (aValue > bValue) {
      return sortConfig.direction === "asc" ? 1 : -1;
    }
    return 0;
  });

  const handleSort = (key: SortKey) => {
    setSortConfig((prev) => ({
      key,
      direction: prev?.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const sortButtonClass = "-ml-2 h-8 gap-1.5 px-2 text-[13px] font-medium";

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="text-base font-semibold">Overall attendance</h2>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64 sm:flex-none">
              <Search
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <Input
                aria-label="Search students"
                placeholder="Search students..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
              />
            </div>
            <Button variant="outline" onClick={() => setSortConfig(null)}>
              Reset
            </Button>
          </div>

          <div className="text-muted-foreground flex flex-wrap items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span aria-hidden className="bg-success size-2 rounded-full" />
              75% and above
            </span>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <span
                aria-hidden
                className="bg-destructive size-2 rounded-full"
              />
              Below 75%
            </span>
          </div>
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-12">S.No</TableHead>
              <TableHead>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSort("name")}
                  className={sortButtonClass}
                >
                  Name
                  <ArrowUpDown aria-hidden className="size-3.5" />
                </Button>
              </TableHead>
              <TableHead className="hidden sm:table-cell">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSort("username")}
                  className={sortButtonClass}
                >
                  Roll number
                  <ArrowUpDown aria-hidden className="size-3.5" />
                </Button>
              </TableHead>
              <TableHead>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSort("percentage")}
                  className={sortButtonClass}
                >
                  Attendance
                  <ArrowUpDown aria-hidden className="size-3.5" />
                </Button>
              </TableHead>
              <TableHead>Classes attended</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedData.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="whitespace-normal">
                  <EmptyState
                    icon={<ClipboardList />}
                    title="No attendance data available"
                    description="Student attendance records will appear here when available."
                  />
                </TableCell>
              </TableRow>
            ) : (
              sortedData.map((item: StudentAttendance, index: number) => {
                const belowThreshold = item.percentage < 75;
                return (
                  <TableRow key={item.username}>
                    <TableCell className="text-muted-foreground">
                      {index + 1}
                    </TableCell>
                    <TableCell>
                      <UserLink
                        username={item.username}
                        className="flex items-center gap-3 transition-opacity hover:opacity-80"
                      >
                        <div className="bg-muted relative size-8 shrink-0 overflow-hidden rounded-full">
                          <Image
                            src={
                              item.image ||
                              "https://i.postimg.cc/zXj77wQG/image.png"
                            }
                            fill
                            sizes="32px"
                            alt={`${item.name}'s profile image`}
                            className="object-cover"
                          />
                        </div>
                        <span className="font-medium">{item.name}</span>
                      </UserLink>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden font-mono text-xs sm:table-cell">
                      {item.username}
                    </TableCell>
                    <TableCell>
                      <Badge variant={belowThreshold ? "danger" : "success"}>
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 rounded-full",
                            belowThreshold ? "bg-destructive" : "bg-success",
                          )}
                        />
                        {Number.isFinite(item.percentage)
                          ? Math.round(item.percentage)
                          : 0}
                        %
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">
                      <span
                        className={cn(
                          item.classesAttended / item.totalClasses < 0.75
                            ? "text-destructive"
                            : "text-success",
                        )}
                      >
                        {item.classesAttended || 0}
                      </span>
                      <span className="text-muted-foreground mx-0.5">/</span>
                      <span>{item.totalClasses || 0}</span>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {sortedData.length > 0 && (
        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>
            Showing {sortedData.length}{" "}
            {sortedData.length === 1 ? "student" : "students"}
          </span>
          <span>
            {sortedData.filter((s) => s.percentage >= 75).length} students with
            attendance ≥75%
          </span>
        </div>
      )}
    </section>
  );
};

export default OverallAttendanceTable;
