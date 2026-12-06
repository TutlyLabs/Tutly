"use client";

import { useState } from "react";
import { Cell, Pie, Tooltip } from "recharts";
import { PieChart as RechartsPieChart, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { UserLink } from "@/components/UserLink";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@tutly/ui/card";
import { ChartContainer, ChartTooltipContent } from "@tutly/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Input } from "@tutly/ui/input";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@tutly/ui/dropdown-menu";
import {
  ClipboardCheck,
  ClipboardList,
  Code2,
  Search,
  SlidersHorizontal,
  Star,
  Target,
} from "lucide-react";
import { EmptyState } from "@tutly/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import ProfessionalProfiles from "@/app/(protected)/profile/_components/ProfessionalProfiles";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";

import Component from "./charts";
import { Skeleton } from "@tutly/ui/skeleton";
import { StatTile, StatTileGrid, StatTileSkeleton } from "./StatTile";

type Assignment =
  RouterOutputs["dashboard"]["getStudentDashboardData"]["courses"][number]["assignments"][number];

interface Props {
  selectedCourse: string;
}

const AssignmentTable = ({
  searchFilteredAssignments,
}: {
  searchFilteredAssignments: (Assignment & { status: string })[];
}) => {
  const router = useRouter();

  const handleAssignmentClick = (assignmentId: string) => {
    router.push(`/assignments/detail?id=${assignmentId}`);
  };

  if (searchFilteredAssignments.length === 0) {
    return (
      <EmptyState
        className="h-[310px]"
        icon={<ClipboardList />}
        title="No assignments to show"
        description="Nothing matches the current search or filter."
      />
    );
  }

  return (
    <div className="h-[310px] w-full overflow-auto">
      <Table className="min-w-[480px]">
        <TableHeader className="bg-card sticky top-0 z-10">
          <TableRow>
            <TableHead className="whitespace-nowrap">Status</TableHead>
            <TableHead className="whitespace-nowrap">Title</TableHead>
            <TableHead className="whitespace-nowrap">Submissions</TableHead>
            <TableHead className="whitespace-nowrap">Points</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {searchFilteredAssignments.map((assignment) => (
            <TableRow
              key={assignment.id}
              className="hover:bg-muted/60 cursor-pointer text-left transition-colors"
              onClick={() => handleAssignmentClick(assignment.id)}
            >
              <TableCell>
                <Badge
                  variant={
                    assignment.status === "Submitted" ? "success" : "danger"
                  }
                >
                  {assignment.status}
                </Badge>
              </TableCell>
              <TableCell className="font-medium whitespace-nowrap">
                {assignment.title}
              </TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">
                {assignment.submissions?.length || 0}
              </TableCell>
              <TableCell className="font-mono whitespace-nowrap tabular-nums">
                {assignment.submissions?.reduce(
                  (total, submission) =>
                    total + (submission.points?.[0]?.score ?? 0),
                  0,
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

const ProgressBars = ({
  submittedCount,
  notSubmittedCount,
  totalAssignments,
}: {
  submittedCount: number;
  notSubmittedCount: number;
  totalAssignments: number;
}) => {
  return (
    <Card className="flex flex-1 flex-col p-4 sm:p-5">
      <h2 className="text-foreground text-base font-semibold">
        Submission summary
      </h2>
      <div className="mt-5 flex flex-1 flex-col justify-center space-y-5">
        {[
          {
            label: "Submitted",
            count: submittedCount,
            color: "bg-success",
          },
          {
            label: "Not submitted",
            count: notSubmittedCount,
            color: "bg-destructive",
          },
        ].map((item) => (
          <div key={item.label} className="space-y-2">
            <div className="text-foreground flex items-center justify-between text-sm font-medium">
              <span>{item.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {item.count}/{totalAssignments} ·{" "}
                {totalAssignments
                  ? ((item.count / totalAssignments) * 100).toFixed(0)
                  : "0"}
                %
              </span>
            </div>
            <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
              <div
                className={`${item.color} h-full rounded-full`}
                style={{
                  width: `${totalAssignments ? ((item.count / totalAssignments) * 100).toFixed(2) : 0}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};

interface Platforms {
  codechef?: string;
  codeforces?: string;
  hackerrank?: string;
  interviewbit?: string;
  leetcode?: string;
  github?: string;
}

const ProfessionalProfilesModal = ({
  children,
  onUpdate,
}: {
  children: React.ReactNode;
  onUpdate?: (profile: { professionalProfiles: Platforms }) => void;
}) => {
  const { data: userProfile } = api.users.getUserProfile.useQuery();
  const { mutate: updateProfile } = api.users.updateUserProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile updated successfully");
    },
    onError: () => {
      toast.error("Failed to update profile");
    },
  });

  const existingProfiles = userProfile?.profile?.professionalProfiles as
    | Record<string, string>
    | undefined;

  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Coding profiles</DialogTitle>
          <DialogDescription>
            Add your handles to track your scores across platforms.
          </DialogDescription>
        </DialogHeader>
        <ProfessionalProfiles
          professionalProfiles={{
            github: existingProfiles?.github ?? "",
            leetcode: existingProfiles?.leetcode ?? "",
            codechef: existingProfiles?.codechef ?? "",
            codeforces: existingProfiles?.codeforces ?? "",
            hackerrank: existingProfiles?.hackerrank ?? "",
            interviewbit: existingProfiles?.interviewbit ?? "",
          }}
          onUpdate={async (profile: { professionalProfiles: Platforms }) => {
            try {
              const handles = {
                codechef: profile.professionalProfiles?.codechef ?? "",
                codeforces: profile.professionalProfiles?.codeforces ?? "",
                hackerrank: profile.professionalProfiles?.hackerrank ?? "",
                leetcode: profile.professionalProfiles?.leetcode ?? "",
                interviewbit: profile.professionalProfiles?.interviewbit ?? "",
                github: profile.professionalProfiles?.github ?? "",
              };

              updateProfile({
                profile: {
                  professionalProfiles: handles as Record<string, string>,
                },
              });
              onUpdate?.(profile);
            } catch (error) {
              toast.error("Something went wrong");
              console.error(error);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
};

type PlatformScoresData = RouterOutputs["codingPlatforms"]["getPlatformScores"];

const PlatformScores = () => {
  const { data: platformScoresData, isLoading } =
    api.codingPlatforms.getPlatformScores.useQuery();

  const platforms = [
    "codechef",
    "codeforces",
    "hackerrank",
    "interviewbit",
    "leetcode",
  ];
  const colors = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
  ];

  const dummyData = platforms.map((platform) => ({
    name: platform,
    value: 20,
  }));

  const shouldShowUpdateProfile =
    !platformScoresData ||
    Object.keys(platformScoresData.percentages).length === 0;

  const platformData = platforms.map((platform) => ({
    name: platform,
    value: platformScoresData?.percentages[platform] ?? 0,
    originalIndex: platforms.indexOf(platform),
  }));

  const sortedPlatformData = platformData.sort((a, b) => b.value - a.value);

  const data = shouldShowUpdateProfile
    ? dummyData
    : sortedPlatformData.map(({ name, value }) => ({ name, value }));

  const renderChart = () => (
    <div className="flex w-full flex-col items-center gap-6">
      <div className="relative h-[180px] w-full">
        <ChartContainer
          config={Object.fromEntries(
            sortedPlatformData.map((platform, index) => [
              platform.name,
              { label: platform.name, color: colors[index] ?? "" },
            ]),
          )}
          className="relative h-[180px] w-full"
        >
          <ResponsiveContainer width="100%" height="100%">
            <RechartsPieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                labelLine={false}
                outerRadius={80}
                fill="var(--chart-1)"
                stroke="var(--card)"
                strokeWidth={2}
                dataKey="value"
              >
                {data.map((_entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={colors[index % colors.length]}
                  />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltipContent />} />
            </RechartsPieChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>
      <div className="w-full space-y-2">
        {sortedPlatformData.map((platform, index) => {
          const score =
            platformScoresData?.[platform.name as keyof PlatformScoresData];
          const percentage = platform.value;
          const isPlatformConfigured =
            score !== null && score !== undefined && percentage > 0;

          return (
            <div key={platform.name} className="flex items-start gap-2.5">
              <div
                aria-hidden
                className="mt-1.5 size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: colors[index] }}
              />
              <div className="flex-1">
                <div className="flex flex-col">
                  <div className="flex items-center justify-between">
                    <span className="text-foreground text-sm font-medium capitalize">
                      {platform.name}
                    </span>
                    {!isPlatformConfigured ? (
                      <ProfessionalProfilesModal onUpdate={() => {}}>
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto p-0 text-xs"
                        >
                          Not configured
                        </Button>
                      </ProfessionalProfilesModal>
                    ) : (
                      <span className="text-foreground font-mono text-sm font-medium tabular-nums">
                        {`${percentage.toFixed(1)}%`}
                      </span>
                    )}
                  </div>
                  {score &&
                    typeof score === "object" &&
                    "problemCount" in score && (
                      <div className="text-muted-foreground flex justify-between text-xs tabular-nums">
                        <span>Problems: {score.problemCount ?? 0}</span>
                        {score.currentRating && (
                          <span>Rating: {Math.round(score.currentRating)}</span>
                        )}
                      </div>
                    )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="mx-auto h-48 w-48 rounded-full" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <Skeleton className="h-4 w-4 rounded-full" />
              <Skeleton className="h-4 flex-1 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (shouldShowUpdateProfile) {
    return (
      <EmptyState
        icon={<Code2 />}
        title="No coding profiles linked"
        description="Add your LeetCode, Codeforces, CodeChef, HackerRank or InterviewBit handles to see your scores here."
        action={
          <ProfessionalProfilesModal onUpdate={() => {}}>
            <Button variant="outline" size="sm">
              Add profiles
            </Button>
          </ProfessionalProfilesModal>
        }
      />
    );
  }

  return renderChart();
};

export function StudentCards({ selectedCourse }: Props) {
  const { data: studentData, isLoading } =
    api.dashboard.getStudentDashboardData.useQuery();
  const [selectedStatus, setSelectedStatus] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <StatTileGrid>
          {[1, 2, 3].map((i) => (
            <StatTileSkeleton key={i} />
          ))}
        </StatTileGrid>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="space-y-3 p-4 sm:p-5 lg:col-span-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-9 w-full" />
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </Card>
          <Card className="space-y-4 p-4 sm:p-5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mx-auto size-40 rounded-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (!studentData) {
    return (
      <Card>
        <EmptyState
          icon={<ClipboardList />}
          title="No course data yet"
          description="Your points, assignments and progress will appear here once you are enrolled in a course."
        />
      </Card>
    );
  }

  const course = studentData.courses.find((c) => c.courseId === selectedCourse);

  const groupedAssignments: Record<
    string,
    (Assignment & { status: string })[]
  > =
    course?.assignments?.reduce(
      (acc, assignment) => {
        const submissionsCount = assignment.submissions?.length ?? 0;
        let status = "Not Submitted";
        if (submissionsCount > 0) {
          status = "Submitted";
        }

        acc[status] ??= [];
        acc[status]?.push({
          ...assignment,
          status,
          submissions: assignment.submissions ?? [],
        });
        return acc;
      },
      {} as Record<string, (Assignment & { status: string })[]>,
    ) ?? {};

  const filteredAssignments =
    selectedStatus === "All"
      ? Object.values(groupedAssignments).flat()
      : (groupedAssignments[selectedStatus] ?? []);

  const searchFilteredAssignments = filteredAssignments.filter((assignment) =>
    assignment.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const totalAssignments = course?.assignments.length ?? 0;
  const submittedCount = groupedAssignments?.Submitted?.length ?? 0;
  const notSubmittedCount = groupedAssignments?.["Not Submitted"]?.length ?? 0;

  const completionPercentage =
    totalAssignments > 0
      ? Math.round((submittedCount / totalAssignments) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-6">
      <StatTileGrid>
        <StatTile
          icon={Star}
          value={course?.totalPoints ?? 0}
          label="Total points earned"
        />
        <StatTile
          icon={Target}
          value={`${completionPercentage}%`}
          label="Course completion"
        />
        <StatTile
          icon={ClipboardCheck}
          value={course?.assignmentsSubmitted ?? 0}
          label="Assignments submitted"
        />
      </StatTileGrid>
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
        <Card className="flex w-full min-w-0 flex-col lg:col-span-2">
          <CardHeader className="flex flex-col gap-2 space-y-0 p-4 pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5 sm:pb-3">
            <div className="flex items-center justify-between gap-2 sm:contents">
              <CardTitle className="text-base">Assignments</CardTitle>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 cursor-pointer sm:order-3"
                    aria-label="Filter assignments"
                  >
                    <SlidersHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>Filter</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {["All", "Submitted", "Not Submitted"].map((status) => (
                    <DropdownMenuCheckboxItem
                      key={status}
                      checked={selectedStatus === status}
                      onCheckedChange={() => setSelectedStatus(status)}
                    >
                      {status}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="relative w-full sm:order-2 sm:ml-auto sm:max-w-[260px]">
              <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="text"
                placeholder="Search assignments…"
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col p-4 pt-0 sm:p-5 sm:pt-0">
            <div className="flex-1">
              <AssignmentTable
                searchFilteredAssignments={searchFilteredAssignments}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="flex w-full min-w-0 flex-col">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 p-4 pb-3 sm:p-5 sm:pb-3">
            <div className="min-w-0">
              <CardTitle className="text-base">Platform scores</CardTitle>
              <CardDescription className="mt-1.5">
                Your standing across coding platforms
              </CardDescription>
            </div>
            <Link
              href="/coding-platforms/leaderboard"
              className="text-primary shrink-0 text-sm font-medium underline-offset-4 hover:underline"
            >
              Leaderboard
            </Link>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-center p-4 pt-0 sm:p-5 sm:pt-0">
            <PlatformScores />
          </CardContent>
        </Card>
      </div>

      {Number(totalAssignments) > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Component
            notSubmitted={notSubmittedCount}
            submitted={submittedCount}
          />
          <ProgressBars
            submittedCount={submittedCount}
            notSubmittedCount={notSubmittedCount}
            totalAssignments={totalAssignments}
          />
        </div>
      )}
    </div>
  );
}
