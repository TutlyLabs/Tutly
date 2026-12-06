"use client";

import jsPDF from "jspdf";
import "jspdf-autotable";
import type { Styles, UserOptions } from "jspdf-autotable";
import { useState, useEffect } from "react";
import Link from "next/link";
import { api } from "@/trpc/react";

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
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
import { ArrowDown, ArrowUp, Columns3, Download } from "lucide-react";
import day from "@tutly/utils/dayjs";

import type { Course } from "@tutly/db/browser";
import NoDataFound from "@/components/NoDataFound";

declare module "jspdf" {
  interface jsPDF {
    autoTable: (options: UserOptions) => jsPDF;
  }
}

export interface DataItem {
  username: string;
  name: string | null;
  submissionLength: number;
  assignmentLength: number;
  score: number;
  submissionEvaluatedLength: number;
  attendance: string;
  mentorUsername: string | null;
}

const Report = ({
  isMentor = false,
  allCourses = [],
  courseId,
}: {
  isMentor?: boolean;
  allCourses?: (Course | null)[];
  courseId: string;
}) => {
  const { data: reportData, isLoading } = api.report.generateReport.useQuery({
    courseId,
  });
  const [data, setData] = useState<DataItem[]>([]);

  useEffect(() => {
    if (reportData) {
      setData(
        [...reportData].sort((a, b) => a.username.localeCompare(b.username)),
      );
    }
  }, [reportData]);

  const [sortColumn, setSortColumn] = useState<string>("submissionLength");
  const [sortOrder, setSortOrder] = useState<string>("desc");
  const [selectedMentor, setSelectedMentor] = useState<string>("");
  const [selectedFormat, setSelectedFormat] = useState<string>("pdf");
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    {
      Username: true,
      Name: true,
      Assignments: true,
      Submissions: true,
      Evaluated: true,
      Score: true,
      Attendance: true,
      Mentor: !isMentor,
    },
  );

  const isAllView = courseId === "all";
  const currentCourse = allCourses.find((course) => course?.id === courseId);

  const uniqueMentors = Array.from(
    new Set(data.map((item) => item.mentorUsername)),
  );

  const columnMapping: Record<string, keyof DataItem> = {
    Username: "username",
    Name: "name",
    Submissions: "submissionLength",
    Assignments: "assignmentLength",
    Score: "score",
    Evaluated: "submissionEvaluatedLength",
    Attendance: "attendance",
    Mentor: "mentorUsername",
  };

  const handleSort = (column: string) => {
    const key = columnMapping[column] || "username";
    if (!key) return;

    const order = sortColumn === key && sortOrder === "asc" ? "desc" : "asc";
    const sortedData = [...data].sort((a, b) => {
      const aValue = a[key];
      const bValue = b[key];
      if (aValue === null) return 1;
      if (bValue === null) return -1;
      if (aValue < bValue) return order === "asc" ? -1 : 1;
      if (aValue > bValue) return order === "asc" ? 1 : -1;
      return 0;
    });
    setSortColumn(key);
    setSortOrder(order);
    setData(sortedData);
  };

  const handleMentorChange = (value: string) => {
    setSelectedMentor(value === "all" ? "" : value);
  };

  const handleFormatChange = (value: string) => {
    setSelectedFormat(value);
  };

  const filteredData = selectedMentor
    ? data.filter((item) => item.mentorUsername === selectedMentor)
    : data;

  const downloadCSV = () => {
    const headers = Object.keys(columnMapping);
    const rows = filteredData.map((item) =>
      headers.map((header) => {
        const key = columnMapping[header] || "username";
        const value = item[key];
        if (value === null) return "";
        if (key === "attendance") {
          return formatAttendance(value);
        }
        return value.toString();
      }),
    );

    const csvContent = [
      headers.join(","),
      ...rows.map((e) => e.join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    const formattedDate = day().format("ddd DD MMM, YYYY hh:mm A");
    link.setAttribute("download", `${formattedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadPDF = () => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const formattedDate = day().format("ddd DD MMM, YYYY hh:mm A");
    const title = `Report - ${currentCourse?.title || "All Courses"} - ${formattedDate}`;
    const titleWidth = doc.getTextWidth(title);
    const titleX = (pageWidth - titleWidth) / 2;

    doc.text(title, titleX, 10);

    const visibleHeaders = [
      "S.No",
      ...Object.keys(columnMapping)
        .filter((column) => visibleColumns[column])
        .map((column) => column),
    ];

    const tableData = filteredData.map((item, index) => [
      index + 1,
      ...Object.entries(columnMapping)
        .filter(([column]) => visibleColumns[column])
        .map(([column, key]) => {
          if (column === "Attendance") {
            return formatAttendance(item[key]);
          }
          return item[key];
        }),
    ]);

    const sideMargin = 5;
    const availableWidth = pageWidth - 2 * sideMargin;

    const columnRatios: Record<string, number> = {
      "S.No": 0.5,
      Name: 2,
      Username: 1.2,
      Mentor: 1.2,
      Submissions: 0.8,
      Assignments: 0.8,
      Score: 0.8,
      Evaluated: 0.8,
      Attendance: 0.8,
    };

    const totalRatio = visibleHeaders.reduce(
      (sum, header) => sum + (columnRatios[header] || 1),
      0,
    );
    const unitWidth = availableWidth / totalRatio;

    const columnWidths = visibleHeaders.map(
      (header) => (columnRatios[header] || 1) * unitWidth,
    );

    const columnStyles: { [key: string]: Partial<Styles> } = {};
    visibleHeaders.forEach((_, index) => {
      if (columnWidths[index] !== undefined) {
        columnStyles[index] = {
          cellWidth: columnWidths[index],
          overflow: "linebreak" as const,
        };
      }
    });

    doc.autoTable({
      head: [visibleHeaders],
      body: tableData,
      startY: 20,
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: 2,
        overflow: "linebreak" as const,
        halign: "center" as const,
        valign: "middle" as const,
        lineWidth: 0.1,
        minCellHeight: 8,
      },
      headStyles: {
        fillColor: [41, 128, 185],
        textColor: 255,
        fontSize: 8,
        fontStyle: "bold",
        halign: "center" as const,
        cellPadding: 3,
      },
      columnStyles,
      margin: {
        left: sideMargin,
        right: sideMargin,
        top: 20,
        bottom: 15,
      },
      didDrawPage: (data: { pageNumber: number }) => {
        doc.setFontSize(8);
        doc.text(`Page ${data.pageNumber}`, sideMargin, pageHeight - 10);
      },
    });

    doc.save(`Report-${formattedDate}.pdf`);
  };

  const handleDownload = () => {
    if (selectedFormat === "csv") {
      downloadCSV();
    } else if (selectedFormat === "pdf") {
      downloadPDF();
    }
  };

  const formatAttendance = (attendance: string | number | null): string => {
    if (attendance === null) return "N/A";
    const attendanceNumber =
      typeof attendance === "string" ? parseFloat(attendance) : attendance;
    if (isNaN(attendanceNumber)) {
      return "N/A";
    }
    return attendanceNumber.toFixed(2) + "%";
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Report"
        description="Submissions, scores and attendance for every student, ready to export."
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex min-w-max items-center gap-2 pb-1">
          <Button
            asChild
            size="sm"
            variant={isAllView ? "default" : "outline"}
            className="rounded-full"
          >
            <Link
              href="/tutor/report/detail?id=all"
              aria-current={isAllView ? "page" : undefined}
            >
              All courses
            </Link>
          </Button>
          {allCourses?.map((course: any) => {
            const active = !isAllView && currentCourse?.id === course?.id;
            return (
              course.isPublished === true && (
                <Button
                  asChild
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="rounded-full"
                  key={course?.id}
                >
                  <Link
                    href={`/tutor/report/detail?id=${course.id}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="block max-w-[160px] truncate sm:max-w-xs">
                      {course.title}
                    </span>
                  </Link>
                </Button>
              )
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-4 sm:p-5">
          <Skeleton className="h-9 w-full sm:w-[200px]" />
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </Card>
      ) : data.length === 0 ? (
        <Card>
          <NoDataFound
            message="Nothing to report yet"
            description="Student activity for this course will appear here once there are enrolments."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
            {isMentor ? (
              <div className="text-muted-foreground flex items-center gap-2 text-sm">
                <span>Mentor</span>
                <Badge variant="muted">{uniqueMentors.join(", ") || "—"}</Badge>
              </div>
            ) : (
              <Select
                value={selectedMentor || "all"}
                onValueChange={handleMentorChange}
              >
                <SelectTrigger
                  className="h-9 w-full sm:w-[200px]"
                  aria-label="Filter by mentor"
                >
                  <SelectValue placeholder="All mentors" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All mentors</SelectItem>
                  {uniqueMentors.map((mentor) => (
                    <SelectItem key={mentor} value={mentor ?? "none"}>
                      {mentor ?? "No mentor"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start sm:w-auto"
                  >
                    <Columns3 />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {Object.keys(visibleColumns)
                    .filter((col) => col !== "Mentor" || !isMentor)
                    .map((column) => (
                      <DropdownMenuCheckboxItem
                        key={column}
                        checked={visibleColumns[column]}
                        onCheckedChange={(checked: boolean) =>
                          setVisibleColumns((prev) => ({
                            ...prev,
                            [column]: checked,
                          }))
                        }
                      >
                        {column}
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <Select
                  value={selectedFormat}
                  onValueChange={handleFormatChange}
                >
                  <SelectTrigger
                    className="h-9 w-full sm:w-[88px]"
                    aria-label="Export format"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pdf">PDF</SelectItem>
                    <SelectItem value="csv">CSV</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleDownload} className="shrink-0">
                  <Download />
                  Download
                </Button>
              </div>
            </div>
          </div>

          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs">S.No</TableHead>
                {Object.keys(columnMapping).map(
                  (column) =>
                    visibleColumns[column] && (
                      <TableHead
                        key={column}
                        onClick={() => handleSort(column)}
                        className="hover:text-foreground cursor-pointer text-xs transition-colors select-none"
                      >
                        <span className="inline-flex items-center gap-1">
                          {column}
                          {sortColumn === columnMapping[column] &&
                            (sortOrder === "asc" ? (
                              <ArrowUp className="size-3.5" />
                            ) : (
                              <ArrowDown className="size-3.5" />
                            ))}
                        </span>
                      </TableHead>
                    ),
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredData.map((row, index) => (
                <TableRow key={index}>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {index + 1}
                  </TableCell>
                  {Object.entries(columnMapping).map(
                    ([column, key]) =>
                      visibleColumns[column] && (
                        <TableCell key={column} className="tabular-nums">
                          {column === "Attendance" ? (
                            formatAttendance(row[key])
                          ) : column === "Username" ? (
                            <Link
                              href={`/u/${row[key]}`}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              {row[key]}
                            </Link>
                          ) : (
                            (row[key] ?? "—")
                          )}
                        </TableCell>
                      ),
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
};

export default Report;
