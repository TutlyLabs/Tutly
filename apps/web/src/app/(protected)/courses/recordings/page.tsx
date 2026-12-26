"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { Recordings } from "../_components/staff/Recordings";

export default function RecordingsPage() {
  const id = useSearchParams().get("id");
  const canEdit = useCan("class", "update");
  const look = useLook();
  if (!canEdit || !id) return <Navigate to="/courses" />;
  if (look !== "new") return <Navigate to={`/courses/detail?id=${id}`} />;
  return <Recordings key={id} courseId={id} />;
}
