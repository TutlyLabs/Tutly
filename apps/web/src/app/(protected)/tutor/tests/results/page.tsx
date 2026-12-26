"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";

const ResultsPage = dynamic(
  () => import("@/components/timed-test/staff/ResultsPage"),
);

export default function TestResultsPage() {
  const testId = useSearchParams().get("id");
  if (!testId) return <Navigate to="/tutor/tests" />;
  return <ResultsPage key={testId} testId={testId} />;
}
