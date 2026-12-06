"use client";

import dayjs from "dayjs";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ImportIcon, Trash2, Upload } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Badge } from "@tutly/ui/badge";
import { Button, buttonVariants } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import { api } from "@/trpc/react";

import BulkImport from "@/components/table/BulkImport";
import type { Column } from "@/components/table/DisplayTable";

const columns: Column[] = [
  {
    key: "Name",
    name: "Name",
    label: "Name",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      message: "Name must be a string",
    },
  },
  {
    key: "UserEmail",
    name: "Email",
    label: "Email",
    type: "email",
    sortable: true,
    filterable: true,
    validation: {
      required: false,
      regex: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      message: "Must be a valid email address",
    },
  },
  {
    key: "JoinTime",
    name: "Join Time",
    label: "Join Time",
    type: "datetime-local",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      message: "Join time is required",
    },
  },
  {
    key: "LeaveTime",
    name: "Leave Time",
    label: "Leave Time",
    type: "datetime-local",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      message: "Leave time is required",
    },
  },
  {
    key: "Duration",
    name: "Duration",
    label: "Duration (Minutes)",
    type: "number",
    sortable: true,
    filterable: true,
    validation: {
      required: true,
      regex: /^\d+$/,
      message: "Duration must be a positive number",
    },
  },
  {
    key: "Guest",
    name: "Guest",
    label: "Guest",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: false,
    },
  },
  {
    key: "RecordingDisclaimerResponse",
    name: "Recording Consent",
    label: "Recording Consent",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: false,
    },
  },
  {
    key: "InWaitingRoom",
    name: "Waiting Room",
    label: "In Waiting Room",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: false,
    },
  },
  {
    key: "username",
    name: "Username",
    label: "Username",
    type: "text",
    sortable: true,
    filterable: true,
    validation: {
      required: false,
    },
    render: (_: unknown, row: Record<string, unknown>) => {
      return String(row.Name).substring(0, 10).toUpperCase();
    },
  },
];

interface AttendanceHeaderProps {
  role: string;
  pastpresentStudents: any[];
  courses: any[];
  currentCourse: any;
  setCurrentCourse: (course: any) => void;
  currentClass: any;
  setCurrentClass: (class_: any) => void;
  onSelectFile: (file: Blob) => void;
  fileData: any[];
  selectedFile: any;
  handleUpload: () => void;
  maxInstructionDuration: number;
  setMaxInstructionDuration: (duration: number) => void;
  handleBulkUpload: (data: any[]) => void;
}

export default function AttendanceHeader({
  role,
  pastpresentStudents,
  courses,
  currentCourse,
  setCurrentCourse,
  currentClass,
  setCurrentClass,
  onSelectFile,
  fileData,
  selectedFile,
  handleUpload,
  maxInstructionDuration,
  setMaxInstructionDuration,
  handleBulkUpload,
}: AttendanceHeaderProps) {
  const deleteAttendance = api.attendances.deleteClassAttendance.useMutation({
    onSuccess: () => {
      toast.success("Attendance deleted successfully");
    },
    onError: () => {
      toast.error("Failed to delete attendance");
    },
  });

  const handleDelete = async (x: string) => {
    await deleteAttendance.mutateAsync({ classId: x });
  };

  const [clientMaxDuration, setClientMaxDuration] = useState<number>(
    isNaN(maxInstructionDuration)
      ? 40
      : Math.max(40, Math.floor(maxInstructionDuration)),
  );

  useEffect(() => {
    let maxDuration = 0;
    const calculateMaxDuration = () => {
      fileData?.forEach((student: any) => {
        if (student.Duration > maxDuration) {
          maxDuration = student.Duration;
        }
      });
      const validDuration =
        isNaN(maxDuration) || maxDuration < 40 ? 40 : Math.floor(maxDuration);
      setClientMaxDuration(validDuration);
      setMaxInstructionDuration(validDuration);
    };

    if (fileData) {
      calculateMaxDuration();
    }
  }, [fileData, setMaxInstructionDuration]);

  const handleClientUpload = async () => {
    const duration = isNaN(clientMaxDuration)
      ? 40
      : Math.max(40, Math.floor(clientMaxDuration));
    setMaxInstructionDuration(duration);
    await new Promise((resolve) => setTimeout(resolve, 100));
    handleUpload();
  };

  const handleClientMaxDuration = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;

    if (value === "") {
      setClientMaxDuration(40);
      setMaxInstructionDuration(40);
      return;
    }

    const newDuration = parseInt(value);

    if (!isNaN(newDuration)) {
      const validDuration = Math.max(40, Math.floor(newDuration));
      setClientMaxDuration(validDuration);
      setMaxInstructionDuration(validDuration);
    }
  };

  return (
    <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
          <div className="w-full space-y-2 sm:w-1/2 lg:w-60">
            <Label htmlFor="attendance-course">Course</Label>
            <Select
              value={currentCourse?.id || ""}
              onValueChange={(value) => {
                const selected = courses?.find(
                  (course: any) => course.id === value,
                );
                setCurrentCourse(selected);
              }}
            >
              <SelectTrigger id="attendance-course" className="w-full">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {courses?.length === 0 ? (
                  <SelectItem value="empty" disabled>
                    <span className="text-muted-foreground">
                      No courses exist
                    </span>
                  </SelectItem>
                ) : (
                  courses?.map((course: any) => (
                    <SelectItem key={course.id} value={course.id}>
                      <span className="truncate">{course.title}</span>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="w-full space-y-2 sm:w-1/2 lg:w-60">
            <Label htmlFor="attendance-class">Class</Label>
            <Select
              value={currentClass?.id || ""}
              onValueChange={(value) => {
                const selected = currentCourse?.classes.find(
                  (x: any) => x.id === value,
                );
                setCurrentClass(selected);
              }}
              disabled={!currentCourse}
            >
              <SelectTrigger id="attendance-class" className="w-full">
                <SelectValue placeholder="Select class" />
              </SelectTrigger>
              <SelectContent>
                {!currentCourse ? (
                  <SelectItem value="empty" disabled>
                    <span className="text-muted-foreground">
                      Select a course first
                    </span>
                  </SelectItem>
                ) : currentCourse.classes.length === 0 ? (
                  <SelectItem value="empty" disabled>
                    <span className="text-muted-foreground">
                      No classes available
                    </span>
                  </SelectItem>
                ) : (
                  currentCourse.classes.map((x: any) => (
                    <SelectItem key={x.id} value={x.id}>
                      <span className="truncate">
                        {x.title} ({dayjs(x.createdAt).format("DD-MM-YYYY")})
                      </span>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        {role === "INSTRUCTOR" && (
          <div className="w-full lg:w-auto">
            {pastpresentStudents.length === 0 ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end lg:justify-end">
                <div className="w-full space-y-2 sm:w-60">
                  <Label htmlFor="attendance-file">Attendance file</Label>
                  <Input
                    id="attendance-file"
                    title="Upload attendance file"
                    type="file"
                    className="cursor-pointer"
                    accept=".csv, .xlsx"
                    disabled={!currentClass}
                    onChange={(e) => {
                      const files = e.target.files;
                      if (!currentClass) {
                        toast.error("Please select a class first");
                      } else if (files && files.length > 0) {
                        const file = files[0];
                        onSelectFile(file as Blob);
                        toast.success(`File selected`);
                      }
                    }}
                  />
                </div>

                <div className="flex h-9 items-center">
                  {currentClass ? (
                    <BulkImport
                      data={[]}
                      columns={columns}
                      onImport={handleBulkUpload}
                    />
                  ) : (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span tabIndex={0} className="inline-flex rounded-md">
                            <Button variant="outline" size="sm" disabled>
                              <ImportIcon />
                              Bulk import
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="bottom">
                          <p>Select a class first</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>

                {fileData && selectedFile && (
                  <>
                    <div className="w-full space-y-2 sm:w-40">
                      <Label htmlFor="attendance-min-duration">
                        Min duration (mins)
                      </Label>
                      <Input
                        id="attendance-min-duration"
                        type="number"
                        min="40"
                        step="1"
                        value={
                          isNaN(clientMaxDuration) ? 40 : clientMaxDuration
                        }
                        onChange={handleClientMaxDuration}
                        onBlur={() => {
                          if (
                            isNaN(clientMaxDuration) ||
                            clientMaxDuration < 40
                          ) {
                            setClientMaxDuration(40);
                            setMaxInstructionDuration(40);
                          }
                        }}
                        placeholder="Min duration (mins)"
                        className="tabular-nums"
                      />
                    </div>
                    <Button
                      onClick={handleClientUpload}
                      className="w-full sm:w-auto"
                    >
                      <Upload />
                      Upload
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <div className="flex justify-start lg:justify-end">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="text-destructive hover:text-destructive hover:bg-destructive/12"
                    >
                      <Trash2 />
                      Delete attendance
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="sm:max-w-md">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Clear attendance?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Continuing will clear the attendance of all students for
                        this class. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="muted">{currentCourse?.title}</Badge>
                      <Badge variant="muted">{currentClass?.title}</Badge>
                    </div>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => handleDelete(currentClass?.id)}
                        className={buttonVariants({ variant: "destructive" })}
                      >
                        Delete attendance
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
