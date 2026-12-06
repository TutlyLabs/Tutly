"use client";

import { useEffect } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";

interface Props {
  selectedCourse: string;
  onCourseChange: (courseId: string) => void;
}

export default function CourseSelector({
  selectedCourse,
  onCourseChange,
}: Props) {
  const { data: courseSelectorData, isLoading } =
    api.dashboard.getCourseSelectorData.useQuery();

  useEffect(() => {
    if (
      courseSelectorData &&
      courseSelectorData.courses.length > 0 &&
      !selectedCourse
    ) {
      onCourseChange(courseSelectorData.courses[0]?.courseId ?? "");
    }
  }, [courseSelectorData, selectedCourse, onCourseChange]);

  if (isLoading) {
    return <Skeleton className="h-9 w-full sm:w-52" />;
  }

  if (!courseSelectorData?.courses.length) {
    return null;
  }

  const { courses } = courseSelectorData;

  return (
    <Select
      value={selectedCourse}
      onValueChange={onCourseChange}
      defaultValue={courses[0]?.courseId ?? ""}
    >
      <SelectTrigger
        aria-label="Course"
        className="w-full cursor-pointer sm:w-52"
      >
        <SelectValue placeholder="Select a course" />
      </SelectTrigger>
      <SelectContent align="end">
        {courses.map((course) => (
          <SelectItem
            key={course.courseId}
            value={course.courseId}
            className="cursor-pointer"
          >
            {course.courseTitle}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
