"use client";

import { Search, Users } from "lucide-react";
import { useState } from "react";
import Image from "next/image";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";
import Link from "next/link";

import { Card, CardContent } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Skeleton } from "@tutly/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { cn } from "@tutly/utils";

type Mentee = RouterOutputs["statistics"]["getAllMentees"][number];

interface TabViewProps {
  mentorName: string;
  menteeName: string;
  courseId: string;
  userRole: "INSTRUCTOR" | "MENTOR";
}

export default function TabView({
  mentorName,
  menteeName,
  courseId,
  userRole,
}: TabViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState(
    mentorName ? "students" : "mentors",
  );

  const { data: mentors, isLoading: mentorsLoading } =
    api.statistics.getAllMentors.useQuery(
      {
        courseId,
      },
      {
        enabled: userRole === "INSTRUCTOR",
      },
    );

  const { data: mentees } = api.statistics.getAllMentees.useQuery({
    courseId,
    mentorUsername: mentorName,
  });

  const filteredMentors = (mentors ?? []).filter((mentor) =>
    mentor.username.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // `mentorUsername` lives on the enrolment row, not the user; reading it off
  // the user meant this link never rendered.
  const menteeMentor = (mentee: Mentee) =>
    mentee.enrolledUsers.find((e) => e.courseId === courseId)?.mentorUsername ??
    null;

  const filteredMentees = (mentees ?? []).filter(
    (mentee) =>
      mentee.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (mentee.mobile ?? "").toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const getHref = (type: "mentor" | "student", username: string) => {
    const params = new URLSearchParams({ id: courseId });
    if (type === "mentor") {
      if (username !== mentorName) params.set("mentor", username);
    } else {
      if (userRole === "MENTOR" || mentorName) params.set("mentor", mentorName);
      if (username !== menteeName) params.set("student", username);
    }
    return `/tutor/statistics/detail?${params.toString()}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        {userRole === "INSTRUCTOR" ? (
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TabsList className="grid w-full grid-cols-2 sm:w-[320px]">
                <TabsTrigger value="mentors">Mentors</TabsTrigger>
                <TabsTrigger value="students">Students</TabsTrigger>
              </TabsList>

              <div className="relative w-full sm:w-[400px]">
                <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                  placeholder="Search by username or mobile"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <TabsContent value="mentors" className="mt-0">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">All mentors</h2>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {filteredMentors.length} mentors
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {mentorsLoading
                  ? [...Array(6)].map((_, i) => (
                      <Card key={i} className="h-[120px]">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-4">
                            <Skeleton className="size-12 rounded-full" />
                            <div className="flex-1 space-y-2">
                              <Skeleton className="h-4 w-24" />
                              <Skeleton className="h-3 w-32" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  : filteredMentors.map((mentor) => (
                      <Link
                        key={mentor.username}
                        href={getHref("mentor", mentor.username)}
                        className="block h-[120px]"
                      >
                        <Card
                          className={cn(
                            "hover:border-foreground/20 h-full transition-[border-color,box-shadow] hover:shadow-sm",
                            mentorName === mentor.username &&
                              "border-primary bg-primary/5 hover:border-primary",
                          )}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start gap-4">
                              <button
                                type="button"
                                className="shrink-0 rounded-full"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  window.open(
                                    `/u/${mentor.username}`,
                                    "_blank",
                                  );
                                }}
                                title="View profile"
                              >
                                {mentor.image ? (
                                  <Image
                                    src={mentor.image}
                                    alt={mentor.username}
                                    width={48}
                                    height={48}
                                    className="rounded-full transition-opacity hover:opacity-80"
                                  />
                                ) : (
                                  <div className="bg-muted flex size-12 items-center justify-center rounded-full transition-opacity hover:opacity-80">
                                    <span className="text-muted-foreground text-base font-medium">
                                      {(mentor.name || mentor.username)
                                        .charAt(0)
                                        .toUpperCase()}
                                    </span>
                                  </div>
                                )}
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {mentor.name || mentor.username}
                                </p>
                                <p className="text-muted-foreground truncate text-sm">
                                  @{mentor.username}
                                </p>
                                {mentor.mobile && (
                                  <p className="text-muted-foreground truncate text-sm">
                                    Mobile {mentor.mobile}
                                  </p>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    ))}
              </div>
              {!mentorsLoading && filteredMentors.length === 0 && (
                <Card>
                  <EmptyState
                    icon={<Users />}
                    title="No mentors found"
                    description="Try a different search."
                  />
                </Card>
              )}
            </TabsContent>

            <TabsContent value="students" className="mt-0">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">All students</h2>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {filteredMentees.length} students
                </p>
              </div>
              {mentorName && (
                <div className="bg-muted mb-4 rounded-lg px-4 py-3">
                  <p className="text-muted-foreground text-sm">
                    Filtered by mentor{" "}
                    <span className="text-foreground font-medium">
                      @{mentorName}
                    </span>
                    <Link
                      href={`/tutor/statistics/detail?id=${courseId}`}
                      className="text-primary ml-2 underline-offset-4 hover:underline"
                    >
                      Clear filter
                    </Link>
                  </p>
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredMentees.map((mentee) => (
                  <Link
                    key={mentee.username}
                    href={getHref("student", mentee.username)}
                    className="block h-[120px]"
                  >
                    <Card
                      className={cn(
                        "hover:border-foreground/20 h-full transition-[border-color,box-shadow] hover:shadow-sm",
                        menteeName === mentee.username &&
                          "border-primary bg-primary/5 hover:border-primary",
                      )}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            className="shrink-0 rounded-full"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              window.open(`/u/${mentee.username}`, "_blank");
                            }}
                            title="View profile"
                          >
                            {mentee.image ? (
                              <Image
                                src={mentee.image}
                                alt={mentee.username}
                                width={48}
                                height={48}
                                className="rounded-full transition-opacity hover:opacity-80"
                              />
                            ) : (
                              <div className="bg-muted flex size-12 items-center justify-center rounded-full transition-opacity hover:opacity-80">
                                <span className="text-muted-foreground text-base font-medium">
                                  {(mentee.name || mentee.username)
                                    .charAt(0)
                                    .toUpperCase()}
                                </span>
                              </div>
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {mentee.name || mentee.username}
                            </p>
                            <p className="text-muted-foreground truncate text-sm">
                              @{mentee.username}
                            </p>
                            {menteeMentor(mentee) && (
                              <p className="text-muted-foreground truncate text-sm">
                                Mentor{" "}
                                <button
                                  type="button"
                                  className="hover:text-primary underline-offset-4 hover:underline"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    window.open(
                                      `/u/${menteeMentor(mentee)}`,
                                      "_blank",
                                    );
                                  }}
                                >
                                  @{menteeMentor(mentee)}
                                </button>
                              </p>
                            )}
                            {mentee.mobile && (
                              <p className="text-muted-foreground truncate text-sm">
                                Mobile {mentee.mobile}
                              </p>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
              {mentees && filteredMentees.length === 0 && (
                <Card>
                  <EmptyState
                    icon={<Users />}
                    title="No students found"
                    description="Try a different search."
                  />
                </Card>
              )}
            </TabsContent>
          </Tabs>
        ) : (
          <div className="w-full">
            <div className="mb-4 flex items-center justify-between">
              <div className="relative w-full sm:w-[400px]">
                <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input
                  placeholder="Search by username or mobile"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">My students</h2>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {filteredMentees.length} students
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredMentees.map((mentee) => (
                  <Link
                    key={mentee.username}
                    href={getHref("student", mentee.username)}
                    className="block h-[120px]"
                  >
                    <Card
                      className={cn(
                        "hover:border-foreground/20 h-full transition-[border-color,box-shadow] hover:shadow-sm",
                        menteeName === mentee.username &&
                          "border-primary bg-primary/5 hover:border-primary",
                      )}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            className="shrink-0 rounded-full"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              window.open(`/u/${mentee.username}`, "_blank");
                            }}
                            title="View profile"
                          >
                            {mentee.image ? (
                              <Image
                                src={mentee.image}
                                alt={mentee.username}
                                width={48}
                                height={48}
                                className="rounded-full transition-opacity hover:opacity-80"
                              />
                            ) : (
                              <div className="bg-muted flex size-12 items-center justify-center rounded-full transition-opacity hover:opacity-80">
                                <span className="text-muted-foreground text-base font-medium">
                                  {(mentee.name || mentee.username)
                                    .charAt(0)
                                    .toUpperCase()}
                                </span>
                              </div>
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {mentee.name || mentee.username}
                            </p>
                            <p className="text-muted-foreground truncate text-sm">
                              @{mentee.username}
                            </p>
                            {mentee.mobile && (
                              <p className="text-muted-foreground truncate text-sm">
                                Mobile {mentee.mobile}
                              </p>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
              {mentees && filteredMentees.length === 0 && (
                <Card>
                  <EmptyState
                    icon={<Users />}
                    title="No students found"
                    description="Try a different search."
                  />
                </Card>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
