"use client";

import { runsCourses } from "@tutly/auth/roles";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import NoDataFound from "@/components/NoDataFound";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";

import { CourseSkeleton } from "../_components/student/CourseSkeleton";

const CourseManageClient = dynamic(
  () => import("./_components/CourseManageClient"),
);
const PeoplePage = dynamic(
  () => import("../_components/staff/people/PeoplePage"),
  { loading: () => <CourseSkeleton /> },
);

export default function ManageCoursePage() {
  const { user } = useAuthSession();
  const id = useSearchParams().get("id");
  const look = useLook();
  if (!user) return <PageLoader />;
  if (!id) return <Navigate to="/courses" />;
  if (look === "new" && user.role !== "STUDENT") {
    return <PeoplePage courseId={id} />;
  }
  if (!runsCourses(user.role)) return <NoDataFound message="Not found" />;
  return <CourseManageClient courseId={id} currentUser={user} />;
}
