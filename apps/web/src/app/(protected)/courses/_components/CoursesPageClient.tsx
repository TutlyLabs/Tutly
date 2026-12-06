"use client";

import { useRouter } from "next/navigation";
import type { SessionUser } from "@/lib/auth";
import type { RouterOutputs } from "@/trpc/react";

import { Card } from "@tutly/ui/card";

import AddCourse from "./AddCourse";
import CourseCard from "./CourseCard";
import { BookOpen } from "lucide-react";

import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";

type EnrolledCourse = RouterOutputs["courses"]["getEnrolledCourses"][number];

interface CoursesPageClientProps {
  user: SessionUser;
  coursesData: EnrolledCourse[] | undefined;
}

export default function CoursesPageClient({
  user,
  coursesData,
}: CoursesPageClientProps) {
  const router = useRouter();

  if (!user) {
    router.push("/sign-in");
    return null;
  }

  if (!coursesData) return null;

  const coursesFinal =
    user.role === "INSTRUCTOR"
      ? coursesData
      : coursesData.filter((course) => course.isPublished);

  const isInstructor = user.role === "INSTRUCTOR" && !user.isAdmin;
  const showEmpty = coursesFinal?.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Courses"
        description={
          showEmpty
            ? undefined
            : `${coursesFinal.length} ${coursesFinal.length === 1 ? "course" : "courses"}`
        }
        actions={isInstructor ? <AddCourse /> : undefined}
      />

      {showEmpty ? (
        <Card>
          <EmptyState
            icon={<BookOpen />}
            title="No courses yet"
            description={
              isInstructor
                ? "Create your first course with the New course button, then add classes and assignments to it."
                : "Your courses will show up here once you are enrolled."
            }
            className="min-h-[40vh]"
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {coursesFinal.map((course) => (
            <CourseCard key={course.id} course={course} currentUser={user} />
          ))}
        </div>
      )}
    </div>
  );
}
