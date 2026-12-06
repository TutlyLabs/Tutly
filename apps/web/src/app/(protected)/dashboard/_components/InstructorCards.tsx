"use client";

import { BookOpen, GraduationCap, Presentation } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { api } from "@/trpc/react";
import { StatTile, StatTileGrid, StatTileSkeleton } from "./StatTile";

interface Props {
  selectedCourse: string;
}

export function InstructorCards({ selectedCourse }: Props) {
  const { data: instructorData, isLoading } =
    api.dashboard.getInstructorDashboardData.useQuery();

  if (isLoading) {
    return (
      <StatTileGrid>
        {[1, 2, 3].map((i) => (
          <StatTileSkeleton key={i} />
        ))}
      </StatTileGrid>
    );
  }

  if (!instructorData) {
    return (
      <Card>
        <EmptyState
          icon={<BookOpen />}
          title="No course data yet"
          description="Create a course to see its classes and enrolled students here."
        />
      </Card>
    );
  }

  const course = instructorData.courses.find(
    (c) => c.courseId === selectedCourse,
  );

  return (
    <StatTileGrid>
      <StatTile
        icon={BookOpen}
        value={instructorData.totalCourses}
        label="Courses created"
      />
      {course && (
        <>
          <StatTile
            icon={Presentation}
            value={course.classCount}
            label="Classes in course"
          />
          <StatTile
            icon={GraduationCap}
            value={course.studentCount}
            label="Students enrolled"
          />
        </>
      )}
    </StatTileGrid>
  );
}
