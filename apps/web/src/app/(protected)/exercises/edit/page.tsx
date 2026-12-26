"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";

import { EditSkeleton } from "./_components/EditSkeleton";

const EditPage = dynamic(() => import("./_components/EditPage"), {
  loading: () => <EditSkeleton />,
});

/** `?id=` to change one, `?courseId=` and `&classId=` or `?practice=1` for a new one. */
export default function ExerciseEditPage() {
  const { user } = useAuthSession();
  const search = useSearchParams();
  if (!user) return <EditSkeleton />;
  if (user.role === "STUDENT" || user.role === "MENTOR")
    return <Navigate to="/assignments" />;
  const id = search.get("id");
  const courseId = search.get("courseId") || null;
  return (
    <EditPage
      key={id ?? courseId ?? "new"}
      id={id}
      courseId={courseId}
      classId={search.get("classId") || null}
      isPractice={search.get("practice") !== null}
    />
  );
}
