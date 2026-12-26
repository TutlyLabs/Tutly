"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useCan } from "@/lib/permissions/client";
import { useLook } from "@/lib/use-look";

import { OutcomePage } from "../_components/outcomes/OutcomePage";

export default function CourseOutcomesPage() {
  const sp = useSearchParams();
  const [id, show] = [sp.get("id"), sp.get("show")];
  const canManage = useCan("course", "update");
  const look = useLook();
  if (!canManage || !id || !show || look !== "new") {
    return <Navigate to="/tutor/report" />;
  }
  return <OutcomePage key={show} courseId={id} show={show} />;
}
