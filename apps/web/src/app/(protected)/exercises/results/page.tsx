"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";

import { ResultsSkeleton } from "./_components/ResultsSkeleton";

const loading = () => <ResultsSkeleton />;
const ResultsPage = dynamic(() => import("./_components/ResultsPage"), {
  loading,
});
const StudentPage = dynamic(() => import("./_components/StudentPage"), {
  loading,
});
const SimilarPage = dynamic(() => import("./_components/SimilarPage"), {
  loading,
});

/** `?id=`, with `&student=` for one of them, or `&similar=1`. */
export default function ExerciseResultsPage() {
  const { user } = useAuthSession();
  const search = useSearchParams();
  const id = search.get("id");
  if (!user) return <ResultsSkeleton />;
  if (!id || user.role === "STUDENT") return <Navigate to="/assignments" />;
  const student = search.get("student");
  if (student) return <StudentPage key={student} id={id} username={student} />;
  if (search.get("similar")) return <SimilarPage id={id} />;
  return <ResultsPage id={id} />;
}
