"use client";

import dynamic from "next/dynamic";

import { MarkingSkeleton } from "@/app/(protected)/assignments/_components/marking/MarkingSkeleton";
import { useLook } from "@/lib/use-look";

import AssignmentDashboard from "../_components/AssignmentDashboard";

const MarkingPage = dynamic(
  () => import("@/app/(protected)/assignments/_components/marking/MarkingPage"),
  { loading: () => <MarkingSkeleton /> },
);

export default function AssignmentSubmissionsPage() {
  return useLook() === "new" ? <MarkingPage /> : <AssignmentDashboard />;
}
