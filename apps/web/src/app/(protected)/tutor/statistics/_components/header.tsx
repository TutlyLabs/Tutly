"use client";

import { api } from "@/trpc/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { ScrollArea, ScrollBar } from "@tutly/ui/scroll-area";

const Header = ({
  courseId,
  userRole,
  username: _username,
}: {
  courseId: string;
  userRole: "INSTRUCTOR" | "MENTOR";
  username: string;
}) => {
  const { data: courses } = api.courses.getAllCourses.useQuery();
  const searchParams = useSearchParams();

  const studentParam = searchParams.get("student");
  const mentorParam = searchParams.get("mentor");

  return (
    <ScrollArea className="-mx-4 sm:mx-0">
      <div className="flex items-center gap-2 px-4 pb-2 sm:px-0">
        {courses?.map((course) => {
          const params = new URLSearchParams({ id: course.id });
          if (userRole === "MENTOR" && mentorParam) {
            params.set("mentor", mentorParam);
          }
          if (studentParam) {
            params.set("student", studentParam);
          }
          const href = `/tutor/statistics/detail?${params.toString()}`;
          const active = course.id === courseId;
          return (
            <Button
              key={course.id}
              asChild
              size="sm"
              variant={active ? "default" : "outline"}
              className="rounded-full"
            >
              <Link href={href} aria-current={active ? "page" : undefined}>
                <span className="max-w-[140px] truncate">{course.title}</span>
              </Link>
            </Button>
          );
        })}
      </div>
      <ScrollBar orientation="horizontal" className="hidden" />
    </ScrollArea>
  );
};

export default Header;
