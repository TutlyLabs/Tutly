"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import Image from "next/image";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";
import Link from "next/link";

import { useDebounce } from "@tutly/hooks";
import { Pagination } from "@/components/table/Pagination";

import { Card, CardContent } from "@tutly/ui/card";
import { Input } from "@tutly/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

type Mentee = RouterOutputs["statistics"]["listMentees"]["items"][number];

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

  const search = useDebounce(searchQuery.trim(), 300) || undefined;
  const [mentorPage, setMentorPage] = useState(1);
  const [menteePage, setMenteePage] = useState(1);
  const [limit, setLimit] = useState(30);

  const { data: mentors, isLoading: mentorsLoading } =
    api.statistics.listMentors.useQuery(
      { courseId, search, page: mentorPage, limit },
      {
        enabled: userRole === "INSTRUCTOR",
        placeholderData: keepPreviousData,
      },
    );

  const { data: mentees } = api.statistics.listMentees.useQuery(
    {
      courseId,
      mentorUsername: mentorName || undefined,
      search,
      page: menteePage,
      limit,
    },
    { placeholderData: keepPreviousData },
  );

  const handleSearch = (value: string) => {
    setSearchQuery(value);
    setMentorPage(1);
    setMenteePage(1);
  };

  const pagination = (
    list: { totalPages: number } | undefined,
    page: number,
    onPageChange: (page: number) => void,
  ) =>
    (list?.totalPages ?? 1) > 1 && (
      <div className="mt-4">
        <Pagination
          currentPage={page}
          totalPages={list?.totalPages ?? 1}
          pageSize={limit}
          onPageChange={onPageChange}
          onPageSizeChange={(size) => {
            setLimit(size);
            setMentorPage(1);
            setMenteePage(1);
          }}
        />
      </div>
    );

  // `mentorUsername` lives on the enrolment row, not the user; reading it off
  // the user meant this link never rendered.
  const menteeMentor = (mentee: Mentee) =>
    mentee.enrolledUsers.find((e) => e.courseId === courseId)?.mentorUsername ??
    null;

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
    <div className="mt-8 space-y-6 md:pb-14">
      <div className="flex items-center justify-between">
        {userRole === "INSTRUCTOR" ? (
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="w-full"
          >
            <div className="mb-6 flex items-center justify-between">
              <TabsList className="grid w-[400px] grid-cols-2">
                <TabsTrigger value="mentors">Mentors</TabsTrigger>
                <TabsTrigger value="students">Students</TabsTrigger>
              </TabsList>

              <div className="relative w-[400px]">
                <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                <Input
                  placeholder="Search by name, username or mobile..."
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <TabsContent value="mentors" className="mt-4">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-medium">All Mentors</h3>
                <p className="text-muted-foreground text-sm">
                  {mentors?.total ?? 0} mentors found
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {mentorsLoading
                  ? [...Array(6)].map((_, i) => (
                      <Card key={i} className="h-[120px]">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-4">
                            <div className="bg-muted h-12 w-12 animate-pulse rounded-full" />
                            <div className="flex-1 space-y-2">
                              <div className="bg-muted h-4 w-24 animate-pulse rounded" />
                              <div className="bg-muted h-3 w-32 animate-pulse rounded" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  : mentors?.items.map((mentor) => (
                      <Link
                        key={mentor.username}
                        href={getHref("mentor", mentor.username)}
                        className="block h-[120px]"
                      >
                        <Card
                          className={`hover:border-primary/50 h-full cursor-pointer transition-all ${
                            mentorName === mentor.username
                              ? "border-primary"
                              : ""
                          }`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start gap-4">
                              <button
                                type="button"
                                className="flex-shrink-0"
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
                                  <div className="bg-muted flex h-12 w-12 items-center justify-center rounded-full transition-opacity hover:opacity-80">
                                    <span className="text-lg font-medium">
                                      {(mentor.name || mentor.username)
                                        .charAt(0)
                                        .toUpperCase()}
                                    </span>
                                  </div>
                                )}
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium">
                                  {mentor.name || mentor.username}
                                </p>
                                <p className="text-muted-foreground truncate text-sm">
                                  username: {mentor.username}
                                </p>
                                {mentor.mobile && (
                                  <p className="text-muted-foreground truncate text-sm">
                                    mobile: {mentor.mobile}
                                  </p>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    ))}
              </div>
              {pagination(mentors, mentorPage, setMentorPage)}
            </TabsContent>

            <TabsContent value="students" className="mt-4">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-medium">All Students</h3>
                <p className="text-muted-foreground text-sm">
                  {mentees?.total ?? 0} students found
                </p>
              </div>
              {mentorName && (
                <div className="bg-muted mb-4 rounded-lg p-4">
                  <p className="text-muted-foreground text-sm">
                    Filtered by mentor:{" "}
                    <span className="font-medium">{mentorName}</span>
                    <Link
                      href={`/tutor/statistics/detail?id=${courseId}`}
                      className="text-primary ml-2 hover:underline"
                    >
                      Clear filter
                    </Link>
                  </p>
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {mentees?.items.map((mentee) => (
                  <Link
                    key={mentee.username}
                    href={getHref("student", mentee.username)}
                    className="block h-[120px]"
                  >
                    <Card
                      className={`hover:border-primary/50 h-full cursor-pointer transition-all ${
                        menteeName === mentee.username ? "border-primary" : ""
                      }`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            className="flex-shrink-0"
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
                              <div className="bg-muted flex h-12 w-12 items-center justify-center rounded-full transition-opacity hover:opacity-80">
                                <span className="text-lg font-medium">
                                  {(mentee.name || mentee.username)
                                    .charAt(0)
                                    .toUpperCase()}
                                </span>
                              </div>
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">
                              {mentee.name || mentee.username}
                            </p>
                            <p className="text-muted-foreground truncate text-sm">
                              username: {mentee.username}
                            </p>
                            {menteeMentor(mentee) && (
                              <p className="text-muted-foreground truncate text-sm">
                                mentor:{" "}
                                <button
                                  className="hover:text-primary hover:underline"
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
                                mobile: {mentee.mobile}
                              </p>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
              {pagination(mentees, menteePage, setMenteePage)}
            </TabsContent>
          </Tabs>
        ) : (
          <div className="w-full">
            <div className="mb-6 flex items-center justify-between">
              <div className="relative w-[400px]">
                <Search className="text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
                <Input
                  placeholder="Search by name, username or mobile..."
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-medium">My Students</h3>
                <p className="text-muted-foreground text-sm">
                  {mentees?.total ?? 0} students found
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {mentees?.items.map((mentee) => (
                  <Link
                    key={mentee.username}
                    href={getHref("student", mentee.username)}
                    className="block h-[120px]"
                  >
                    <Card
                      className={`hover:border-primary/50 h-full cursor-pointer transition-all ${
                        menteeName === mentee.username ? "border-primary" : ""
                      }`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            className="flex-shrink-0"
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
                              <div className="bg-muted flex h-12 w-12 items-center justify-center rounded-full transition-opacity hover:opacity-80">
                                <span className="text-lg font-medium">
                                  {(mentee.name || mentee.username)
                                    .charAt(0)
                                    .toUpperCase()}
                                </span>
                              </div>
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">
                              {mentee.name || mentee.username}
                            </p>
                            <p className="text-muted-foreground truncate text-sm">
                              username: {mentee.username}
                            </p>
                            {mentee.mobile && (
                              <p className="text-muted-foreground truncate text-sm">
                                mobile: {mentee.mobile}
                              </p>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
              {pagination(mentees, menteePage, setMenteePage)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
