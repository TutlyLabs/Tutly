"use client";

import { Users, ClipboardCheck, FileText } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { api } from "@/trpc/react";
import { StatTile, StatTileGrid, StatTileSkeleton } from "./StatTile";

interface Props {
  selectedCourse: string;
}

export function MentorCards({ selectedCourse }: Props) {
  const { data: mentorData, isLoading } =
    api.dashboard.getMentorDashboardData.useQuery();

  if (isLoading) {
    return (
      <StatTileGrid>
        {[1, 2, 3].map((i) => (
          <StatTileSkeleton key={i} />
        ))}
      </StatTileGrid>
    );
  }

  if (!mentorData) {
    return (
      <Card>
        <EmptyState
          icon={<Users />}
          title="No mentor data yet"
          description="Your mentee and evaluation numbers will appear here once you are assigned to a course."
        />
      </Card>
    );
  }

  const course = mentorData.courses.find((c) => c.courseId === selectedCourse);

  return (
    <StatTileGrid>
      <StatTile
        icon={Users}
        value={course?.menteeCount ?? 0}
        label="Assigned mentees"
      />
      <StatTile
        icon={ClipboardCheck}
        value={course?.evaluatedAssignments ?? 0}
        label="Assignments evaluated"
      />
      <StatTile
        icon={FileText}
        value={course?.totalSubmissions ?? 0}
        label="Total submissions"
      />
    </StatTileGrid>
  );
}
