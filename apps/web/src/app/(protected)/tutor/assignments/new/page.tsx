"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { NewAssignmentPage } from "../_components/form/AssignmentFormPage";

export default function NewAssignment() {
  const sp = useSearchParams();
  const courseId = sp.get("course");
  const canAdd = useCan("assignment", "create");
  const look = useLook();
  if (look !== "new" || !canAdd || !courseId)
    return <Navigate to="/tutor/assignments" />;
  return (
    <NewAssignmentPage
      key={courseId}
      courseId={courseId}
      classId={sp.get("class")}
    />
  );
}
