"use client";

import { ShieldAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { EmptyState } from "@tutly/ui/empty-state";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import Playground from "../_components/Playground";

type SandpackFile = {
  code: string;
  hidden?: boolean;
  active?: boolean;
  readOnly?: boolean;
};
type SandpackFiles = { [key: string]: SandpackFile };

export default function HtmlCssJsPlaygroundPage() {
  const { user } = useAuthSession();
  const sp = useSearchParams();
  const assignmentId = sp.get("assignmentId") ?? "";
  const submissionId = sp.get("submissionId") ?? "";

  const submissionQ = api.submissions.getSubmissionForPlayground.useQuery(
    { submissionId },
    { enabled: Boolean(submissionId) },
  );

  if (!user) return <PageLoader />;
  if (submissionId && submissionQ.isLoading) return <PageLoader />;
  if (submissionId && !submissionQ.data) {
    return (
      <EmptyState
        icon={<ShieldAlert />}
        title="Submission not available"
        description="Access denied, or the submission could not be found."
      />
    );
  }

  const initialFiles = submissionQ.data?.initialFiles as
    | SandpackFiles
    | undefined;

  return (
    <Playground
      assignmentId={assignmentId}
      initialFiles={initialFiles}
      template="static"
      currentUser={user}
    />
  );
}
