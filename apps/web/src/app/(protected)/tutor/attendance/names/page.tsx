"use client";

import { runsCourses } from "@tutly/auth/roles";
import dynamic from "next/dynamic";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";

import { PeopleSkeleton } from "../_components/staff/AttendanceSkeleton";

const OpenNames = dynamic(() => import("../_components/staff/OpenNames"), {
  loading: () => (
    <div className="mx-auto max-w-[73.5rem]">
      <PeopleSkeleton />
    </div>
  ),
});

export default function OpenNamesPage() {
  const { user } = useAuthSession();
  const isNew = useLook() === "new";
  if (!isNew || !runsCourses(user?.role))
    return <Navigate to="/tutor/attendance" />;
  return <OpenNames />;
}
