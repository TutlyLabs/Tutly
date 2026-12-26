"use client";

import dynamic from "next/dynamic";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import {
  GridSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import { PullToRefresh } from "@/components/native/PullToRefresh";
import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { api } from "@/trpc/react";
import { useLook } from "@/lib/use-look";

import CoursesPageClient from "./_components/CoursesPageClient";
import { CourseSkeleton } from "./_components/student/CourseSkeleton";

const StudentCourse = dynamic(
  () =>
    import("./_components/student/StudentCourse").then((m) => m.StudentCourse),
  { loading: () => <CourseSkeleton /> },
);

const MyCourses = dynamic(() => import("./_components/student/MyCourses"), {
  loading: () => <CourseSkeleton />,
});

const StaffCourses = dynamic(() => import("./_components/staff/StaffCourses"), {
  loading: () => <CourseSkeleton />,
});

export default function CoursesPage() {
  const { user } = useAuthSession();
  const look = useLook();
  const hasPlan = useHasPlan();
  if (look === "new" && user && user.role !== "STUDENT") {
    return <StaffCourses />;
  }
  if (look === "new" && hasPlan) return <MyCourses />;
  return <EnrolledCourses />;
}

function EnrolledCourses() {
  const { user } = useAuthSession();
  const q = api.courses.getEnrolledCourses.useQuery();

  const isStudentLook = useLook() === "new" && user?.role === "STUDENT";
  if (isStudentLook && q.isLoading) return <CourseSkeleton />;
  const [only, second] = q.data ?? [];
  if (isStudentLook && only && !second) {
    return <StudentCourse courseId={only.id} single />;
  }

  if (!user || q.isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4">
        <PageHeaderSkeleton />
        <GridSkeleton count={8} />
      </div>
    );
  }

  return (
    <PullToRefresh onRefresh={() => q.refetch()}>
      <CoursesPageClient user={user} coursesData={q.data} />
    </PullToRefresh>
  );
}
