"use client";

import { useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import type { User, Course } from "@tutly/db/browser";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { ScrollArea, ScrollBar } from "@tutly/ui/scroll-area";
import { RankList, RankRow } from "./RankList";

type SubmissionWithRelations = {
  id: string;
  totalPoints: number;
  submissionDate: Date;
  enrolledUser: {
    user: Pick<User, "id" | "name" | "username" | "image">;
    mentor: {
      username: string;
    };
  };
  assignment: {
    class: {
      course: {
        id: string;
        title: string;
        startDate: Date;
      };
    };
  };
};

type CourseWithClasses = Course & {
  classes: Array<{
    createdAt: Date;
  }>;
};

interface LeaderboardData {
  userId: string;
  totalPoints: number;
  name: string;
  username: string;
  image: string | null;
  rank: number;
}

interface LeaderboardProps {
  currentUser: Pick<User, "id" | "name" | "username" | "image" | "role">;
  submissions: SubmissionWithRelations[];
  courses: CourseWithClasses[];
}

export default function Leaderboard({
  currentUser,
  submissions,
  courses,
}: LeaderboardProps) {
  const [currentCourse, setCurrentCourse] = useState<string>(
    courses[0]?.id || "",
  );
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardData[]>([]);

  const visibleCourses = useMemo(
    () => courses.filter((c) => c.isPublished),
    [courses],
  );

  useEffect(() => {
    const filteredSubmissions = submissions.filter((submission) =>
      currentUser.role === "INSTRUCTOR"
        ? submission.enrolledUser.mentor.username === currentUser.username &&
          submission.assignment.class.course.id === currentCourse
        : submission.assignment.class.course.id === currentCourse,
    );

    const leaderboardMap = new Map<string, LeaderboardData>();
    filteredSubmissions.forEach((submission) => {
      const userId = submission.enrolledUser.user.id;
      const totalPoints = submission.totalPoints;
      if (leaderboardMap.has(userId)) {
        const existing = leaderboardMap.get(userId)!;
        existing.totalPoints += totalPoints;
      } else {
        leaderboardMap.set(userId, {
          userId,
          totalPoints,
          name: submission.enrolledUser.user.name,
          username: submission.enrolledUser.user.username,
          image: submission.enrolledUser.user.image,
          rank: 0,
        });
      }
    });
    const arr = Array.from(leaderboardMap.values())
      .filter((d) => d.totalPoints > 0)
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .map((d, i) => ({ ...d, rank: i + 1 }));
    setLeaderboardData(arr);
  }, [currentCourse, submissions, currentUser.role, currentUser.username]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Leaderboard"
        description="Top scorers in this course."
      />

      <ScrollArea className="-mx-4 sm:mx-0">
        <div className="flex items-center gap-2 px-4 sm:px-0">
          {visibleCourses.map((course) => (
            <Button
              key={course.id}
              size="sm"
              variant={currentCourse === course.id ? "default" : "outline"}
              className="shrink-0 rounded-full"
              onClick={() => setCurrentCourse(course.id)}
            >
              {course.title}
            </Button>
          ))}
        </div>
        <ScrollBar orientation="horizontal" className="hidden" />
      </ScrollArea>

      {leaderboardData.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Trophy />}
            title="No scores yet"
            description="Submit assignments to earn points and climb the board."
          />
        </Card>
      ) : (
        <RankList>
          {leaderboardData.map((entry) => (
            <RankRow
              key={entry.userId}
              entry={entry}
              rank={entry.rank}
              isMe={entry.username === currentUser.username}
            />
          ))}
        </RankList>
      )}
    </div>
  );
}
