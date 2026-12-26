"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";

const SetupPage = dynamic(
  () => import("@/components/timed-test/setup/SetupPage"),
);

/** `?course=` for a new test, `?id=` for one that is there. */
export default function EditTestPage() {
  const params = useSearchParams();
  const canEdit = useCan("assignment", "update");
  const testId = params.get("id");
  const courseId = params.get("course");
  if (!canEdit || (!testId && !courseId)) return <Navigate to="/tutor/tests" />;
  return <SetupPage testId={testId} courseId={courseId} />;
}
