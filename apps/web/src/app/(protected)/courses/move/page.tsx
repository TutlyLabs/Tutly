"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { MoveClasses } from "../_components/staff/MoveClasses";

export default function MoveClassesPage() {
  const sp = useSearchParams();
  const id = sp.get("id");
  const canMove = useCan("class", "update");
  const look = useLook();
  if (!canMove || !id) return <Navigate to="/courses" />;
  if (look !== "new") return <Navigate to={`/courses/detail?id=${id}`} />;
  return <MoveClasses key={id} courseId={id} first={sp.get("classId")} />;
}
