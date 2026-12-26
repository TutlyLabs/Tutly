"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { useLook } from "@/lib/use-look";

import { CourseSkeleton } from "../_components/student/CourseSkeleton";

const loading = () => <CourseSkeleton />;
const MarksPage = dynamic(() => import("./_components/MarksPage"), { loading });
const ColumnPage = dynamic(() => import("./_components/ColumnPage"), {
  loading,
});
const OwnMarks = dynamic(() => import("./_components/OwnMarks"), { loading });

export default function CourseMarksPage() {
  const { user } = useAuthSession();
  const params = useSearchParams();
  const look = useLook();
  const courseId = params.get("id");
  const columnId = params.get("column");
  if (!courseId) return <Navigate to="/courses" />;
  if (look !== "new") return <Navigate to={`/courses/detail?id=${courseId}`} />;
  if (!user) return <CourseSkeleton />;
  if (user.role === "STUDENT") return <OwnMarks courseId={courseId} />;
  return columnId ? (
    <ColumnPage key={columnId} courseId={courseId} columnId={columnId} />
  ) : (
    <MarksPage courseId={courseId} />
  );
}
