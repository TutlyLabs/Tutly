"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { OneStudent } from "../_components/OneStudent";

export default function StudentReportPage() {
  const sp = useSearchParams();
  const [id, username] = [sp.get("id"), sp.get("username")];
  const canRead = useCan("enrollment", "list");
  const look = useLook();
  if (!canRead || !id || !username || look !== "new") {
    return <Navigate to="/tutor/report" />;
  }
  return <OneStudent courseId={id} username={username} />;
}
