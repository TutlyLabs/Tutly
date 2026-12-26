"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import AssignmentDetailClient from "../_components/AssignmentDetailClient";
import { AssignmentSkeleton } from "../_components/student/AssignmentsSkeleton";

const StudentAssignment = dynamic(
  () => import("../_components/student/StudentAssignment"),
  { loading: () => <AssignmentSkeleton /> },
);

export default function AssignmentDetailPage() {
  const { user } = useAuthSession();
  const sp = useSearchParams();
  const assignmentId = sp.get("id");

  const flagQ = api.featureFlags.isEnabled.useQuery({
    key: "sandbox_submission",
  });

  const isNew = useLook() === "new" && user?.role === "STUDENT";

  if (!user || flagQ.isLoading)
    return isNew ? <AssignmentSkeleton /> : <PageLoader />;
  if (!assignmentId) return <Navigate to="/assignments" />;
  if (isNew)
    return (
      <StudentAssignment
        key={assignmentId}
        assignmentId={assignmentId}
        hasSandbox={Boolean(flagQ.data)}
      />
    );

  const searchParams: Record<string, string> = {};
  for (const [k, v] of sp.entries()) searchParams[k] = v;

  return (
    <AssignmentDetailClient
      key={assignmentId}
      assignmentId={assignmentId}
      currentUser={user}
      searchParams={searchParams}
      isSandboxSubmissionEnabled={Boolean(flagQ.data)}
    />
  );
}
