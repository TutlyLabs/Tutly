"use client";

import { Navigate } from "@/components/auth/Navigate";
import QuestionList from "@/components/timed-test/staff/QuestionList";
import { useCan } from "@/lib/permissions/client";

export default function QuestionsPage() {
  return useCan("assignment", "update") ? (
    <QuestionList />
  ) : (
    <Navigate to="/tutor/tests" />
  );
}
