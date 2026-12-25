"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";

import { ClassSkeleton } from "../_components/staff/AttendanceSkeleton";

const ClassAttendance = dynamic(
  () => import("../_components/staff/ClassAttendance"),
  { loading: () => <ClassSkeleton /> },
);

export default function ClassAttendancePage() {
  const id = useSearchParams().get("id");
  const isNew = useLook() === "new";
  if (!id) return <Navigate to="/tutor/attendance" />;
  if (!isNew) return <Navigate to={`/tutor/attendance?classId=${id}`} />;
  return <ClassAttendance key={id} classId={id} />;
}
