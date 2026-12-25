"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { EditCourse } from "../_components/staff/EditCourse";

export default function EditCoursePage() {
  const id = useSearchParams().get("id");
  const canEdit = useCan("course", "update");
  const look = useLook();
  if (!canEdit || !id) return <Navigate to="/courses" />;
  if (look !== "new") return <Navigate to="/courses" />;
  return <EditCourse key={id} courseId={id} />;
}
