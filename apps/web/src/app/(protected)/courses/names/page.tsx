"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { ClassNames } from "./_components/ClassNames";

export default function ClassNamesPage() {
  const id = useSearchParams().get("id");
  const canRename = useCan("class", "update");
  const look = useLook();
  if (!canRename || !id) return <Navigate to="/courses" />;
  if (look !== "new") return <Navigate to={`/courses/detail?id=${id}`} />;
  return <ClassNames courseId={id} />;
}
