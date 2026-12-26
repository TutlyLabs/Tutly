"use client";

import type { Styles } from "jspdf-autotable";
import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "@tutly/ui/toast";
import { loadWithRetry } from "@/lib/load-with-retry";
import { profilePath } from "@/lib/profile-path";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";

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
import { Button } from "@tutly/ui/button";
import { Download, Columns3 } from "lucide-react";
import day from "@tutly/utils/dayjs";

import { ListSkeleton } from "@/components/loader/Skeletons";
import NoDataFound from "@/components/NoDataFound";
import { Pagination } from "@/components/table/Pagination";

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

const ALL_MENTORS = "all";
const NO_MENTOR = "none";
const MIN_PAGE_SIZE = 10;

const Report = ({
  isMentor = false,
  allCourses = [],
  courseId,
}: {
  isMentor?: boolean;
  allCourses?: RouterOutputs["report"]["getReportPageData"]["courses"];
  courseId: string;
}) => {
  const utils = api.useUtils();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [sortColumn, setSortColumn] = useState<keyof DataItem>("username");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [selectedMentor, setSelectedMentor] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const { data: report, isLoading } = api.report.listReport.useQuery(
    {
      courseId,
      page,
      limit,
      sort: sortColumn,
      direction: sortOrder,
      mentorUsername: selectedMentor ?? undefined,
    },
    { placeholderData: keepPreviousData },
  );
  const data = report?.items ?? [];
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

  const uniqueMentors = report?.mentors ?? [];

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
    setSortOrder(sortColumn === key && sortOrder === "asc" ? "desc" : "asc");
    setSortColumn(key);
    setPage(1);
  };

  const handleMentorChange = (value: string) => {
    setSelectedMentor(
      value === ALL_MENTORS ? null : value === NO_MENTOR ? "" : value,
    );
    setPage(1);
  };

  const handleFormatChange = (value: string) => {
    setSelectedFormat(value);
  };

  /** Exports cover every page, in the order and filter shown on screen. */
  const loadExportRows = async (): Promise<DataItem[]> => {
    const rows = await utils.report.generateReport.fetch({ courseId });
    const value = (row: DataItem) =>
      sortColumn === "attendance"
        ? parseFloat(row.attendance)
        : row[sortColumn];
    return rows
      .filter(
        (row) =>
          selectedMentor === null || row.mentorUsername === selectedMentor,
      )
      .sort((a, b) => {
        const [first, second] =
          sortOrder === "asc" ? [value(a), value(b)] : [value(b), value(a)];
        const order =
          typeof first === "number" && typeof second === "number"
            ? first - second
            : String(first ?? "").localeCompare(String(second ?? ""));
        return order || a.username.localeCompare(b.username);
      });
  };

  const downloadCSV = (rowsToExport: DataItem[]) => {
    const headers = Object.keys(columnMapping);
    const rows = rowsToExport.map((item) =>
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

  const downloadPDF = async (rowsToExport: DataItem[]) => {
    const [{ jsPDF }, { autoTable }] = await loadWithRetry(() =>
      Promise.all([import("jspdf"), import("jspdf-autotable")]),
    );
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

    const tableData = rowsToExport.map((item, index) => [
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

    autoTable(doc, {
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

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const rows = await loadExportRows();
      if (selectedFormat === "csv") downloadCSV(rows);
      else await downloadPDF(rows);
    } catch {
      toast.failed("download the report");
    } finally {
      setIsDownloading(false);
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
    <div className="flex w-full flex-col gap-4 md:pb-14">
      {/* Course navigation pills */}
      <div className="-mx-1 overflow-x-auto px-1">
        <div className="bg-muted/40 inline-flex min-w-max items-center gap-1 rounded-full p-1">
          <Link
            href="/tutor/report/detail?id=all"
            className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              isAllView
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All Courses
          </Link>
          {allCourses?.map(
            (course: any) =>
              course.isPublished === true && (
                <Link
                  href={`/tutor/report/detail?id=${course.id}`}
                  className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    !isAllView && currentCourse?.id === course?.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  key={course?.id}
                >
                  <span className="block max-w-[160px] truncate sm:max-w-xs">
                    {course.title}
                  </span>
                </Link>
              ),
          )}
        </div>
      </div>

      {isLoading ? (
        <ListSkeleton rows={8} />
      ) : data.length === 0 && selectedMentor === null ? (
        <div>
          <p className="mt-20 mb-5 flex items-center justify-center text-xl font-semibold">
            No data available to generate report!
          </p>
          <NoDataFound message="No data available to generate report!" />
        </div>
      ) : (
        <div className="bg-card relative overflow-hidden rounded-xl border shadow-sm">
          {/* Filter and control section */}
          <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            {isMentor ? (
              <div className="text-muted-foreground flex items-center gap-2 text-xs">
                <span className="font-medium tracking-wide uppercase">
                  Mentor
                </span>
                <span className="bg-muted text-foreground rounded-md px-2 py-1 text-xs font-medium">
                  {uniqueMentors.join(", ") || "—"}
                </span>
              </div>
            ) : (
              <Select
                value={
                  selectedMentor === null
                    ? ALL_MENTORS
                    : selectedMentor || NO_MENTOR
                }
                onValueChange={handleMentorChange}
              >
                <SelectTrigger className="h-9 w-full text-sm sm:w-[200px]">
                  <SelectValue placeholder="All Mentors" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_MENTORS}>All Mentors</SelectItem>
                  {uniqueMentors.map((mentor) => (
                    <SelectItem key={mentor} value={mentor || NO_MENTOR}>
                      {mentor || "No Mentor"}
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
                    size="sm"
                    className="h-9 w-full justify-start gap-2 sm:w-auto"
                  >
                    <Columns3 className="h-3.5 w-3.5" />
                    View Columns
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

              <div className="flex w-full overflow-hidden rounded-md border sm:w-auto">
                <Select
                  value={selectedFormat}
                  onValueChange={handleFormatChange}
                >
                  <SelectTrigger className="h-9 w-full rounded-none border-0 border-r text-sm shadow-none sm:w-[88px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pdf">PDF</SelectItem>
                    <SelectItem value="csv">CSV</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  onClick={() => void handleDownload()}
                  disabled={isDownloading}
                  size="sm"
                  className="h-9 flex-1 gap-2 rounded-none whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </Button>
              </div>
            </div>
          </div>

          {/* Table section */}
          <div className="w-full overflow-x-auto">
            <table className="text-foreground w-full border-collapse text-left text-sm">
              <thead className="bg-muted/60 text-muted-foreground text-[11px] tracking-wide uppercase">
                <tr>
                  <th className="border-border cursor-pointer truncate border-b px-3 py-2.5 font-medium sm:px-4 sm:py-3">
                    S.No
                  </th>
                  {Object.keys(columnMapping).map(
                    (column) =>
                      visibleColumns[column] && (
                        <th
                          key={column}
                          onClick={() => handleSort(column)}
                          className="border-border hover:text-foreground cursor-pointer truncate border-b px-3 py-2.5 font-medium transition-colors sm:px-4 sm:py-3"
                        >
                          {column}
                          {sortColumn === columnMapping[column] &&
                            (sortOrder === "asc" ? " ↑" : " ↓")}
                        </th>
                      ),
                  )}
                </tr>
              </thead>
              <tbody>
                {data.map((row, index) => (
                  <tr
                    key={row.username}
                    className="hover:bg-muted/40 border-border border-b transition-colors last:border-0"
                  >
                    <td className="text-muted-foreground px-3 py-2.5 tabular-nums sm:px-4 sm:py-3">
                      {(page - 1) * limit + index + 1}
                    </td>
                    {Object.entries(columnMapping).map(
                      ([column, key]) =>
                        visibleColumns[column] && (
                          <td
                            key={column}
                            className="px-3 py-2.5 sm:px-4 sm:py-3"
                          >
                            {column === "Attendance" ? (
                              formatAttendance(row[key])
                            ) : column === "Username" ? (
                              <Link
                                href={profilePath(String(row[key]))}
                                className="text-primary hover:underline"
                              >
                                {row[key]}
                              </Link>
                            ) : (
                              row[key]
                            )}
                          </td>
                        ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(report?.total ?? 0) > MIN_PAGE_SIZE && (
            <div className="border-t p-3">
              <Pagination
                currentPage={page}
                totalPages={report?.totalPages ?? 1}
                pageSize={limit}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setLimit(size);
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Report;
