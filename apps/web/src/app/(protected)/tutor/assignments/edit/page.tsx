"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { EditAssignmentPage } from "../_components/form/AssignmentFormPage";

export default function EditAssignment() {
  const id = useSearchParams().get("id");
  const canEdit = useCan("assignment", "update");
  const look = useLook();
  if (!id) return <Navigate to="/tutor/assignments" />;
  if (look !== "new" || !canEdit)
    return <Navigate to={`/assignments/detail?id=${id}`} />;
  return <EditAssignmentPage key={id} id={id} />;
}
