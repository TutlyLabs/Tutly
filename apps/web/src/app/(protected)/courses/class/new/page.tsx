"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { ClassFormPage } from "../_components/staff/ClassFormPage";

export default function NewClassPage() {
  const id = useSearchParams().get("id");
  const canCreate = useCan("class", "create");
  const look = useLook();
  if (!id || !canCreate) return <Navigate to="/courses" />;
  if (look !== "new") return <Navigate to={`/courses/detail?id=${id}`} />;
  return <ClassFormPage key={id} courseId={id} />;
}
