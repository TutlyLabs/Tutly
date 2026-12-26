"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { ClassFormPage } from "../_components/staff/ClassFormPage";

export default function EditClassPage() {
  const params = useSearchParams();
  const id = params.get("id");
  const classId = params.get("classId");
  const canEdit = useCan("class", "update");
  const look = useLook();
  if (!id || !classId || !canEdit) return <Navigate to="/courses" />;
  if (look !== "new") {
    return <Navigate to={`/courses/class?id=${id}&classId=${classId}`} />;
  }
  return <ClassFormPage key={classId} courseId={id} classId={classId} />;
}
