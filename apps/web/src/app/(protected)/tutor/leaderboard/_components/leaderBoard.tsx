"use client";

import { useEffect, useState, useCallback } from "react";
import { Trophy } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { ScrollArea, ScrollBar } from "@tutly/ui/scroll-area";
import { useRouter, useSearchParams } from "next/navigation";

import {
  RankList,
  RankRow,
} from "@/app/(protected)/leaderboard/_components/RankList";

interface Submission {
  id: string;
  totalPoints: number;
  enrolledUser: {
    user: {
      id: string;
      name: string;
      username: string;
      image: string | null;
    };
    mentor: {
      username: string;
    } | null;
  };
  assignment: {
    class: {
      course: {
        id: string;
      } | null;
    } | null;
  };
  points: Array<{ score: number | null }>;
  rank: number;
}

interface Course {
  id: string;
  title: string;
  isPublished: boolean;
}

interface Mentor {
  id: string;
  username: string;
  name: string;
  image: string | null;
  mobile: string | null;
  courseId: string | null;
}

interface CurrentUser {
  id: string;
  username: string;
  role: string;
  name?: string;
  email?: string | null;
  image?: string | null;
  organizationId?: string | null;
}

interface LeaderboardProps {
  submissions: Submission[];
  courses: Course[];
  currentUser: CurrentUser;
  mentors?: Mentor[];
  selectedCourse?: string | null;
  selectedMentor?: string | null;
}

const LeaderBoard = ({
  submissions,
  courses,
  currentUser,
  mentors,
  selectedCourse,
}: LeaderboardProps) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeMentor, setActiveMentor] = useState<string | null>(null);

  const handleCourseChange = useCallback(
    (courseId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("course", courseId);
      params.delete("mentor");
      router.push(`?${params.toString()}`);
      setActiveMentor(null);
    },
    [router, searchParams],
  );

  useEffect(() => {
    if (!selectedCourse && courses[0]) {
      handleCourseChange(courses[0].id);
    }
  }, [selectedCourse, courses, handleCourseChange]);

  const [leaderboardData, setLeaderboardData] = useState<
    Array<{
      userId: string;
      totalPoints: number;
      name: string;
      username: string;
      image: string | null;
      rank: number;
    }>
  >([]);

  useEffect(() => {
    const filteredSubmissions = submissions.filter((submission) =>
      currentUser.role === "INSTRUCTOR"
        ? activeMentor
          ? submission.enrolledUser.mentor?.username === activeMentor
          : true
        : true,
    );

    const leaderboardMap = new Map<
      string,
      {
        userId: string;
        totalPoints: number;
        name: string;
        username: string;
        image: string | null;
        rank: number;
      }
    >();

    filteredSubmissions.forEach((submission) => {
      const userId = submission.enrolledUser.user.id;
      const totalPoints = submission.totalPoints;
      if (leaderboardMap.has(userId)) {
        leaderboardMap.get(userId)!.totalPoints += totalPoints;
      } else {
        leaderboardMap.set(userId, {
          userId: userId,
          totalPoints: totalPoints,
          name: submission.enrolledUser.user.name,
          username: submission.enrolledUser.user.username,
          image: submission.enrolledUser.user.image,
          rank: submission.rank,
        });
      }
    });

    const leaderboardArray = Array.from(leaderboardMap.values());
    leaderboardArray.sort((a, b) => b.totalPoints - a.totalPoints);

    setLeaderboardData(leaderboardArray);
  }, [selectedCourse, submissions, activeMentor, currentUser.role]);

  const visibleCourses = courses
    ?.filter((c) => c.isPublished)
    .sort((a, b) => a.title.localeCompare(b.title));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Leaderboard"
        description="Top scorers in your courses."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ScrollArea className="-mx-4 min-w-0 sm:mx-0">
          <div className="flex items-center gap-2 px-4 sm:px-0">
            {visibleCourses?.map((course) => (
              <Button
                key={course.id}
                size="sm"
                variant={selectedCourse === course.id ? "default" : "outline"}
                className="shrink-0 rounded-full"
                onClick={() => handleCourseChange(course.id)}
              >
                <span className="max-w-[160px] truncate">{course.title}</span>
              </Button>
            ))}
          </div>
          <ScrollBar orientation="horizontal" className="hidden" />
        </ScrollArea>

        {currentUser.role === "INSTRUCTOR" && (
          <Select
            value={activeMentor || ""}
            onValueChange={(value) =>
              setActiveMentor(value === "all" ? null : value)
            }
          >
            <SelectTrigger
              aria-label="Mentor"
              className="w-full shrink-0 sm:w-52"
            >
              <SelectValue placeholder="All mentors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All mentors</SelectItem>
              {mentors
                ?.filter((mentor) => mentor.courseId == selectedCourse)
                .map((mentor) => (
                  <SelectItem key={mentor.id} value={mentor.username}>
                    {mentor.username}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {leaderboardData.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Trophy />}
            title="No scores yet"
            description="Points will appear here once submissions are evaluated."
          />
        </Card>
      ) : (
        <RankList>
          {leaderboardData
            .filter((d) => d.totalPoints > 0)
            .map((data, index) => (
              <RankRow
                key={data.userId}
                entry={data}
                rank={index + 1}
                isMe={currentUser.username === data.username}
              />
            ))}
        </RankList>
      )}
    </div>
  );
};

export default LeaderBoard;
