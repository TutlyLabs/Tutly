"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { PageLayout } from "@/components/PageLayout";
import { useLook } from "@/lib/use-look";

import { CourseSkeleton } from "../_components/student/CourseSkeleton";

const CourseDetailsClient = dynamic(
  () => import("./_components/CourseDetailsClient"),
);
const StudentCourse = dynamic(
  () =>
    import("../_components/student/StudentCourse").then((m) => m.StudentCourse),
  { loading: () => <CourseSkeleton /> },
);

const StaffCourse = dynamic(() => import("../_components/staff/StaffCourse"), {
  loading: () => <CourseSkeleton />,
});

export default function CoursePage() {
  const { user } = useAuthSession();
  const id = useSearchParams().get("id");
  const look = useLook();
  if (!user) return <PageLoader />;
  if (!id) return <Navigate to="/courses" />;
  if (look === "new" && user.role === "STUDENT") {
    return <StudentCourse courseId={id} />;
  }
  if (look === "new") return <StaffCourse courseId={id} />;
  return (
    <PageLayout forceClose className="!p-0">
      <CourseDetailsClient user={user} courseId={id} />
    </PageLayout>
  );
}
