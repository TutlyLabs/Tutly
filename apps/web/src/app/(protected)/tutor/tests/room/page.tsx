"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";

const RoomPage = dynamic(
  () => import("@/components/timed-test/staff/RoomPage"),
);

export default function TestRoomPage() {
  const testId = useSearchParams().get("id");
  if (!testId) return <Navigate to="/tutor/tests" />;
  return <RoomPage key={testId} testId={testId} />;
}
