"use client";

import { LayoutGrid, List, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSearchParams } from "next/navigation";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { Pagination } from "@/components/table/Pagination";
import { loadWithRetry } from "@/lib/load-with-retry";
import { touchArea } from "@/lib/touch-area";
import { cn } from "@tutly/utils";
import { api } from "@/trpc/react";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";

import AttendanceHeader from "./AttendanceHeader";
import EditAttendanceDialog, {
  type EditableAttendanceRecord,
} from "./EditAttendanceDialog";
import OverallAttendanceTable from "./OverallAttendanceTable";

interface Student {
  Name: string;
  username: string;
  JoinTime: string;
  LeaveTime: string;
  Duration: string;
  UserEmail: string;
  RecordingDisclaimerResponse: string;
  InWaitingRoom: string;
}

type Summary = RouterOutputs["attendances"]["getClassAttendanceSummary"];
type RosterFilter = NonNullable<
  RouterInputs["attendances"]["listClassAttendance"]["filter"]
>;

interface AttendanceClientProps {
  courses: any[];
  role: string;
}

export default function AttendanceClient({
  courses,
  role,
}: AttendanceClientProps) {
  const searchParams = useSearchParams();
  const courseIdFromUrl = searchParams.get("courseId");
  const classIdFromUrl = searchParams.get("classId");

  const [fileData, setFileData] = useState<any>([]);
  const [selectedFile, setSelectedFile] = useState<any>();
  const [currentCourse, setCurrentCourse] = useState<any>(null);
  const [currentClass, setCurrentClass] = useState<any>(null);
  const [users, setUsers] = useState<any>([]);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [editingRecord, setEditingRecord] =
    useState<EditableAttendanceRecord | null>(null);
  const canEditRecords = role === "INSTRUCTOR";
  const [showOverallAttendance, setShowOverallAttendance] = useState(true);

  useEffect(() => {
    if (courseIdFromUrl && courses.length > 0) {
      const course = courses.find((c: any) => c.id === courseIdFromUrl);
      if (course) {
        setCurrentCourse(course);
      }
    }
  }, [courseIdFromUrl, courses]);

  const { data: classesData } = api.classes.getClassesByCourseId.useQuery(
    { courseId: currentCourse?.id },
    { enabled: !!currentCourse },
  );

  useEffect(() => {
    if (classIdFromUrl && classesData) {
      const classItem = classesData.find((c) => c.id === classIdFromUrl);
      if (classItem) {
        setCurrentClass(classItem);
      }
    }
  }, [classIdFromUrl, classesData]);

  // Matching an uploaded file and moving a record both need every student.
  const needsUsers = !!currentCourse && (!!selectedFile || !!editingRecord);
  const getMentorStudents = api.courses.getMentorStudents.useQuery(
    { courseId: currentCourse?.id },
    { enabled: needsUsers && role === "MENTOR" },
  );

  const getAllEnrolledUsers = api.users.getAllEnrolledUsers.useQuery(
    { courseId: currentCourse?.id },
    { enabled: needsUsers && role === "INSTRUCTOR" },
  );

  useEffect(() => {
    if (!currentCourse) {
      return;
    }

    if (role === "MENTOR" && getMentorStudents.data) {
      setUsers(
        getMentorStudents.data.map((student) => ({
          ...student,
          username: student.username || "",
          name: student.name || "",
        })),
      );
    }

    if (role === "INSTRUCTOR" && getAllEnrolledUsers.data) {
      setUsers(getAllEnrolledUsers.data);
    }
  }, [currentCourse, role, getMentorStudents.data, getAllEnrolledUsers.data]);

  const handleStudentClick = (student: any) => {
    setSelectedStudent(student);
  };

  const onSelectFile = async (file: Blob) => {
    setSelectedFile(file);
    try {
      const XLSX = await loadWithRetry(() => import("xlsx"));
      const reader = new FileReader();

      reader.onload = (e) => {
        const result = e.target!.result;
        const workbook = XLSX.read(result, {
          type: "binary",
          cellDates: true,
        });
        const worksheetName = workbook.SheetNames[0];
        const worksheet = worksheetName
          ? workbook.Sheets[worksheetName]
          : undefined;
        if (!worksheet) {
          throw new Error("Worksheet not found");
        }
        const data = XLSX.utils.sheet_to_json(worksheet, {
          defval: "",
          range: { s: { c: 0, r: 3 }, e: { c: 6, r: 10000 } },
        });

        const modifiedData = data.map((row: any) => ({
          Name: row["Name (Original Name)"],
          username: String(row["Name (Original Name)"])
            .substring(0, 10)
            .toUpperCase(),
          JoinTime: row["Join Time"],
          LeaveTime: row["Leave Time"],
          Duration: row["Duration (Minutes)"],
          UserEmail: row["User Email"],
          RecordingDisclaimerResponse: row["Recording Disclaimer Response"],
          InWaitingRoom: row["In Waiting Room"],
        }));
        setFileData(modifiedData);
      };
      reader.onerror = () => {
        throw new Error("Error in reading file");
      };

      reader.readAsBinaryString(file);
    } catch (e: any) {
      toast.error(e.message);
      setFileData([]);
      setSelectedFile(null);
    }
  };

  const handleBulkUpload = (data: any) => {
    try {
      setSelectedFile("input.file");
      const modifiedData = data.map((row: any) => ({
        Name: row.Name,
        username: String(row.Name).substring(0, 10).toUpperCase(),
        JoinTime: row.JoinTime,
        LeaveTime: row.LeaveTime,
        Duration: row.Duration,
        UserEmail: row.UserEmail,
        RecordingDisclaimerResponse: row.RecordingDisclaimerResponse,
        InWaitingRoom: row.InWaitingRoom,
      }));
      setFileData(modifiedData);
    } catch (error) {
      console.error("Error in bulk upload:", error);
      toast.error("Failed to process bulk upload data");
      setFileData([]);
      setSelectedFile(null);
    }
  };

  const utils = api.useUtils();
  const { data: summary } = api.attendances.getClassAttendanceSummary.useQuery(
    { classId: currentClass?.id },
    { enabled: !!currentClass },
  );
  const hasRecords = (summary?.recorded ?? 0) > 0;

  useEffect(() => setFileData([]), [currentClass?.id]);

  const postAttendance = api.attendances.postAttendance.useMutation({
    onSuccess: () => {
      toast.success("Attendance uploaded successfully");
      void utils.attendances.invalidate();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to upload attendance");
    },
  });

  const handleUpload = async () => {
    if (!currentClass?.id) {
      toast.error("Please select a class first");
      return;
    }

    toast.loading("uploading attendance...");

    try {
      await postAttendance.mutateAsync({
        classId: currentClass.id,
        data: presentStudents,
        maxInstructionDuration: Number(maxInstructionDuration),
      });
      toast.dismiss();
    } catch (e) {
      toast.dismiss();
    }
  };

  const aggregatedStudents = (Array.isArray(fileData) ? fileData : []).reduce(
    (acc: any, student: Student) => {
      if (!student?.username) return acc;

      const username = student.username;
      const duration = parseInt(String(student.Duration)) || 0;
      const name = student.Name || "";

      if (!acc[username]) {
        acc[username] = {
          Name: name,
          Joins: [
            {
              JoinTime: student.JoinTime || "",
              LeaveTime: student.LeaveTime || "",
              ActualName: name,
              Duration: duration,
            },
          ],
          Duration: duration,
          username: username,
          attended: true,
        };
      } else {
        acc[username].Joins.push({
          JoinTime: student.JoinTime || "",
          LeaveTime: student.LeaveTime || "",
          ActualName: name,
          Duration: duration,
        });
        acc[username].Duration += duration;
      }
      return acc;
    },
    {},
  );

  const sortedAggregatedStudents = Object.values(aggregatedStudents).sort(
    (a: any, b: any) => {
      const usernameA = String(a.username || "").toUpperCase();
      const usernameB = String(b.username || "").toUpperCase();
      return usernameA.localeCompare(usernameB);
    },
  );

  const modifiedAggregatedStudents = sortedAggregatedStudents.map(
    (student: any) => {
      if (role === "MENTOR") {
        const matchedUser = Array.isArray(users)
          ? users.find((user: any) => user.username === student.username)
          : null;
        return {
          ...student,
          Present: student.attended,
          username: student.username || "",
          ActualName: matchedUser?.name || student.Name || "",
        };
      }

      const matchedUser = Array.isArray(users)
        ? users.find((user: any) => user.username === student.username)
        : null;
      if (matchedUser) {
        return {
          ...student,
          Present: true,
          username: matchedUser.username || student.username,
          ActualName: matchedUser.name || student.Name,
        };
      } else {
        return {
          ...student,
          Present: false,
          username: student.username || "",
          ActualName: student.Name || "",
        };
      }
    },
  );

  const combinedStudents = modifiedAggregatedStudents.map((student: any) => ({
    ...student,
    Name: student.ActualName,
    username: student.username,
  }));
  const presentStudents = combinedStudents.filter(
    (student: any) => student.Present === true,
  );
  const absentStudents = combinedStudents.filter(
    (student: any) => !student.Present,
  );

  const allStudents = [...presentStudents];
  if (role === "MENTOR") {
    const absentAssignedStudents = users
      .filter(
        (user: any) =>
          !presentStudents.find((p: any) => p.username === user.username),
      )
      .map((user: any) => ({
        ...user,
        Present: false,
        Duration: 0,
        Joins: [],
      }));
    allStudents.push(...absentAssignedStudents);
  } else {
    allStudents.push(...absentStudents);
  }

  const [username, setUsername] = useState<string>("");
  const [openEditName, setOpenEditName] = useState<number>(0);
  const handleEditUsername = (from: any, to: any) => {
    const newFileData = fileData.map((student: any) => ({
      ...student,
      username: student.username.replace(from, to),
    }));
    setFileData(newFileData);
  };

  const [maxInstructionDuration, setMaxInstructionDuration] = useState(0);

  return (
    <div className="p-2 sm:p-4 md:pb-14">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
            Attendance
          </h1>
          <p className="text-muted-foreground mt-1 text-xs sm:text-sm">
            Mark and monitor students attendance
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowOverallAttendance(!showOverallAttendance)}
          className={cn(
            "gap-1 self-start text-xs sm:gap-2 sm:self-auto sm:text-sm",
            touchArea,
          )}
        >
          {showOverallAttendance ? (
            <>
              <List className="h-3 w-3 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Show Class Attendance</span>
              <span className="sm:hidden">Class View</span>
            </>
          ) : (
            <>
              <LayoutGrid className="h-3 w-3 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Show Overall Attendance</span>
              <span className="sm:hidden">Overall View</span>
            </>
          )}
        </Button>
      </div>

      {!showOverallAttendance ? (
        <>
          <AttendanceHeader
            role={role}
            hasRecords={hasRecords}
            courses={courses}
            currentCourse={currentCourse}
            setCurrentCourse={setCurrentCourse}
            currentClass={currentClass}
            setCurrentClass={setCurrentClass}
            onSelectFile={onSelectFile}
            fileData={fileData}
            selectedFile={selectedFile}
            handleBulkUpload={handleBulkUpload}
            handleUpload={handleUpload}
            maxInstructionDuration={maxInstructionDuration}
            setMaxInstructionDuration={setMaxInstructionDuration}
          />

          {fileData && selectedFile && !hasRecords && (
            <AttendanceTable
              presentStudents={presentStudents}
              users={users}
              absentStudents={absentStudents}
              handleStudentClick={handleStudentClick}
              openEditName={openEditName}
              setOpenEditName={setOpenEditName}
              username={username}
              setUsername={setUsername}
              handleEditUsername={handleEditUsername}
              maxInstructionDuration={maxInstructionDuration}
              flag={false}
            />
          )}

          {hasRecords && summary && (
            <ClassRoster
              key={currentClass.id}
              classId={currentClass.id}
              summary={summary}
              handleStudentClick={handleStudentClick}
              onEditRecord={canEditRecords ? setEditingRecord : undefined}
            />
          )}
        </>
      ) : (
        <OverallAttendanceTable />
      )}

      <EditAttendanceDialog
        key={editingRecord?.id ?? "closed"}
        record={editingRecord}
        users={Array.isArray(users) ? users : []}
        onClose={() => setEditingRecord(null)}
      />

      <Dialog
        open={!!selectedStudent}
        onOpenChange={() => setSelectedStudent(null)}
      >
        <DialogContent className="max-w-[95vw] overflow-hidden sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-medium sm:text-lg">
              Attendance Details for{" "}
              {selectedStudent?.Name ||
                selectedStudent?.user?.name ||
                "Unknown"}
            </DialogTitle>
          </DialogHeader>

          <div className="w-full overflow-x-auto text-sm">
            <table className="w-full min-w-[400px]">
              <thead>
                <tr>
                  <th className="bg-muted/30 border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                    Actual Name
                  </th>
                  <th className="bg-muted/30 border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                    Join Time
                  </th>
                  <th className="bg-muted/30 border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                    Leave Time
                  </th>
                  <th className="bg-muted/30 border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                    Duration
                  </th>
                </tr>
              </thead>
              <tbody>
                {(selectedStudent?.Joins || selectedStudent?.data)?.map(
                  (join: any, index: number) => (
                    <tr key={index}>
                      <td className="border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                        {join.ActualName}
                      </td>
                      <td className="border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                        {join.JoinTime}
                      </td>
                      <td className="border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                        {join.LeaveTime}
                      </td>
                      <td className="border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm">
                        {join.Duration}
                      </td>
                    </tr>
                  ),
                )}
                <tr className="bg-muted/30">
                  <td className="border px-2 py-1 text-xs font-medium sm:px-3 sm:py-1.5 sm:text-sm">
                    Total Duration
                  </td>
                  <td className="border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm"></td>
                  <td className="border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm"></td>
                  <td className="border px-2 py-1 text-xs font-medium sm:px-3 sm:py-1.5 sm:text-sm">
                    {selectedStudent?.Duration ||
                      selectedStudent?.attendedDuration}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The recorded attendance of one class, a page at a time. */
function ClassRoster({
  classId,
  summary,
  handleStudentClick,
  onEditRecord,
}: {
  classId: string;
  summary: Summary;
  handleStudentClick: (student: any) => void;
  onEditRecord?: (record: EditableAttendanceRecord) => void;
}) {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<RosterFilter>("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const { data } = api.attendances.listClassAttendance.useQuery(
    {
      classId,
      search: useDebounce(search.trim(), 300) || undefined,
      filter: tab,
      page,
      limit,
    },
    { placeholderData: keepPreviousData },
  );
  const rows = (data?.items ?? []).map((student) => ({
    ...student,
    ActualName: student.name,
    isAbsent: student.id === null,
  }));

  return (
    <>
      <AttendanceTable
        presentStudents={rows}
        users={[]}
        absentStudents={[]}
        handleStudentClick={handleStudentClick}
        onEditRecord={onEditRecord}
        flag={true}
        roster={{
          search,
          setSearch: (value: string) => {
            setSearch(value);
            setPage(1);
          },
          tab,
          setTab: (value: RosterFilter) => {
            setTab(value);
            setPage(1);
          },
          counts: summary,
          offset: (page - 1) * limit,
        }}
      />
      {(data?.totalPages ?? 1) > 1 && (
        <div className="mx-auto mt-3 w-full max-w-7xl">
          <Pagination
            currentPage={page}
            totalPages={data?.totalPages ?? 1}
            pageSize={limit}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setLimit(size);
              setPage(1);
            }}
          />
        </div>
      )}
    </>
  );
}

const AttendanceTable = ({
  presentStudents,
  users,
  absentStudents,
  handleStudentClick,
  openEditName,
  setOpenEditName,
  username,
  setUsername,
  handleEditUsername,
  maxInstructionDuration,
  onEditRecord,
  flag,
  roster,
}: any) => {
  const [localSearch, setLocalSearch] = useState("");
  const [localTab, setLocalTab] = useState("all");
  const searchQuery = roster ? roster.search : localSearch;
  const setSearchQuery = roster ? roster.setSearch : setLocalSearch;
  const activeTab = roster ? roster.tab : localTab;
  const setActiveTab = roster ? roster.setTab : setLocalTab;

  const allStudents = [
    ...presentStudents,
    ...users
      .filter(
        (user: any) =>
          !presentStudents.find((p: any) => p.username === user.username),
      )
      .map((user: any) => ({
        ...user,
        ActualName: user.name,
        Duration: 0,
        Joins: [],
        isAbsent: true,
      })),
  ];

  const filteredStudents = allStudents.filter((student: any) => {
    if (roster) return true;
    const matchesSearch = Object.values(student).some((value) =>
      String(value).toLowerCase().includes(searchQuery.toLowerCase()),
    );

    if (!matchesSearch) return false;

    switch (activeTab) {
      case "present":
        return flag
          ? student.attended
          : !student.isAbsent && student.Duration >= maxInstructionDuration;
      case "absent":
        return flag
          ? !student.attended
          : student.isAbsent || student.Duration < maxInstructionDuration;
      case "short":
        return (
          (student.Duration || student.attendedDuration) > 0 &&
          (student.Duration || student.attendedDuration) < 60
        );
      default:
        return true;
    }
  });
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <Tabs
          defaultValue="all"
          value={activeTab}
          onValueChange={setActiveTab}
          className="w-full overflow-x-auto pb-1 sm:w-auto"
        >
          <TabsList className="bg-muted/40 inline-flex h-12 w-max items-center gap-1 rounded-lg p-1 sm:h-9 sm:w-auto">
            <TabsTrigger
              value="all"
              className="gap-1 text-xs max-sm:h-10 sm:gap-2 sm:text-sm"
            >
              All
              <span className="bg-muted rounded-full px-1.5 py-0.5 text-xs">
                {roster ? roster.counts.total : allStudents.length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="present"
              className="gap-1 text-xs max-sm:h-10 sm:gap-2 sm:text-sm"
            >
              <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 sm:h-2 sm:w-2" />
              Present
              <span className="bg-muted rounded-full px-1.5 py-0.5 text-xs">
                {roster
                  ? roster.counts.present
                  : presentStudents.filter((p: any) =>
                      flag ? p.attended : p.Duration >= maxInstructionDuration,
                    ).length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="absent"
              className="gap-1 text-xs max-sm:h-10 sm:gap-2 sm:text-sm"
            >
              <div className="h-1.5 w-1.5 rounded-full bg-red-500 sm:h-2 sm:w-2" />
              Absent
              <span className="bg-muted rounded-full px-1.5 py-0.5 text-xs">
                {roster
                  ? roster.counts.absent
                  : users.filter(
                      (u: any) =>
                        !presentStudents.find(
                          (p: any) =>
                            p.username === u.username &&
                            p.Duration >= maxInstructionDuration,
                        ),
                    ).length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="short"
              className="gap-1 text-xs max-sm:h-10 sm:gap-2 sm:text-sm"
            >
              <div className="h-1.5 w-1.5 rounded-full bg-yellow-500 sm:h-2 sm:w-2" />
              {"<"}60min
              <span className="bg-muted rounded-full px-1.5 py-0.5 text-xs">
                {roster
                  ? roster.counts.short
                  : presentStudents.filter(
                      (s: any) =>
                        (s.Duration || s.attendedDuration) > 0 &&
                        (s.Duration || s.attendedDuration) < 60,
                    ).length}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:max-w-xs">
          <Search className="text-muted-foreground/70 absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search students…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-background h-10 pl-9 text-sm sm:h-9"
          />
        </div>
      </div>

      <div className="bg-card overflow-x-auto rounded-xl border shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="w-10 sm:w-16">S.No</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="hidden sm:table-cell">Username</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead className="hidden sm:table-cell">Date</TableHead>
              <TableHead className="hidden sm:table-cell">Times</TableHead>
              <TableHead className={onEditRecord ? "w-28" : "w-14 sm:w-16"}>
                {onEditRecord ? "Actions" : "View"}
              </TableHead>
              {absentStudents.length > 0 && (
                <TableHead className="w-14 sm:w-16">Edit</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStudents.map((student: any, index: number) => (
              <TableRow
                key={index}
                className={`hover:bg-muted/50 ${student.isAbsent ? "bg-muted/30" : ""}`}
              >
                <TableCell className="py-2 text-xs sm:py-4 sm:text-sm">
                  {(roster?.offset ?? 0) + index + 1}
                </TableCell>
                <TableCell className="py-2 text-xs font-medium sm:py-4 sm:text-sm">
                  {student.ActualName || student.user?.name}
                </TableCell>
                <TableCell className="hidden py-2 text-xs sm:table-cell sm:py-4 sm:text-sm">
                  {openEditName === index + 1 ? (
                    <Input
                      type="text"
                      onChange={(e) => setUsername(e.target.value)}
                      defaultValue={student.username}
                      className="text-xs sm:text-sm"
                    />
                  ) : (
                    student.username
                  )}
                </TableCell>
                <TableCell className="py-2 text-xs sm:py-4 sm:text-sm">
                  {student.Duration > 0 || student.attendedDuration > 0 ? (
                    <Badge
                      variant="outline"
                      className={`${
                        (
                          flag
                            ? !student.attended
                            : student.Duration < Number(maxInstructionDuration)
                        )
                          ? "bg-red-500/10 text-red-500 hover:bg-red-500/10 dark:text-red-400"
                          : (
                                !flag
                                  ? student.Duration < 60
                                  : student.attendedDuration < 60
                              )
                            ? "bg-yellow-500/10 text-yellow-700 hover:bg-yellow-500/10 dark:text-yellow-500"
                            : "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-500"
                      }`}
                    >
                      {flag ? student.attendedDuration : student.Duration}
                    </Badge>
                  ) : (
                    "-"
                  )}
                </TableCell>
                <TableCell className="hidden py-2 text-xs sm:table-cell sm:py-4 sm:text-sm">
                  {flag
                    ? student.data?.[0]?.JoinTime
                      ? student.data[0].JoinTime.split("T")[0]
                      : "-"
                    : student.Joins?.[0]?.JoinTime
                      ? student.Joins[0].JoinTime.split(" ")[0]
                      : "-"}
                </TableCell>
                <TableCell className="hidden py-2 text-xs sm:table-cell sm:py-4 sm:text-sm">
                  {flag
                    ? student.data?.length || "-"
                    : student.Joins?.length || "-"}
                </TableCell>
                <TableCell className="py-2 text-xs sm:py-4 sm:text-sm">
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn("h-7 px-2 text-xs", touchArea)}
                    onClick={() => handleStudentClick(student)}
                  >
                    View
                  </Button>
                  {onEditRecord && student.id && !student.isAbsent && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn("h-7 px-2 text-xs", touchArea)}
                      onClick={() => onEditRecord(student)}
                    >
                      Edit
                    </Button>
                  )}
                </TableCell>
                {absentStudents.length > 0 && (
                  <TableCell className="py-2 text-xs sm:py-4 sm:text-sm">
                    {student.isUnknown && (
                      <>
                        {openEditName !== index + 1 ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className={cn("h-7 px-2 text-xs", touchArea)}
                            onClick={() => setOpenEditName(index + 1)}
                          >
                            Edit
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className={cn("h-7 px-2 text-xs", touchArea)}
                            onClick={() => {
                              setOpenEditName(0);
                              handleEditUsername(student.username, username);
                            }}
                          >
                            Save
                          </Button>
                        )}
                      </>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {filteredStudents.length === 0 && (
        <div className="text-muted-foreground py-8 text-center">
          No students match your search criteria
        </div>
      )}
    </div>
  );
};
