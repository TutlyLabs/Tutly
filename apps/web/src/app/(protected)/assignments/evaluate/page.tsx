"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { PageLayout } from "@/components/PageLayout";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import { ScreenSkeleton } from "../_components/marking/ScreenSkeleton";
import ResizablePanelLayout from "../_components/ResizablePanelLayout";

const MarkingScreen = dynamic(
  () => import("../_components/marking/MarkingScreen"),
  { loading: () => <ScreenSkeleton /> },
);

function decodeSandboxTemplate(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return value;
  }
}

export default function EvaluatePage() {
  const { user } = useAuthSession();
  const sp = useSearchParams();
  const assignmentId = sp.get("id");
  const isNew = useLook() === "new";
  if (!isNew || !user || !assignmentId || user.role === "STUDENT")
    return <TodayEvaluatePage />;
  return (
    <MarkingScreen
      key={assignmentId}
      assignmentId={assignmentId}
      submissionId={sp.get("submissionId") ?? undefined}
      username={sp.get("username") ?? undefined}
    />
  );
}

function TodayEvaluatePage() {
  const { user } = useAuthSession();
  const sp = useSearchParams();
  const assignmentId = sp.get("id");
  const submissionId = sp.get("submissionId") ?? undefined;
  const username = sp.get("username") ?? undefined;

  const q = api.assignments.getAssignmentEvaluateData.useQuery(
    {
      assignmentId: assignmentId ?? "",
      submissionId,
      username,
      compact: true,
    },
    {
      enabled: Boolean(user && assignmentId),
      placeholderData: (previous) =>
        previous?.assignment?.id === assignmentId ? previous : undefined,
    },
  );

  if (!user || q.isLoading) return <PageLoader />;
  if (!assignmentId) return <Navigate to="/assignments" />;
  if (user.role === "STUDENT") {
    return <Navigate to={`/assignments/detail?id=${assignmentId}`} />;
  }
  if (!q.data) {
    return <Navigate to="/assignments" />;
  }

  const { assignment, submission } = q.data;
  const assignmentWithDecodedTemplate = assignment
    ? {
        ...assignment,
        sandboxTemplate: decodeSandboxTemplate(
          (assignment as { sandboxTemplate?: unknown }).sandboxTemplate,
        ),
      }
    : null;

  return (
    <PageLayout forceClose className="overflow-hidden !p-0">
      <ResizablePanelLayout
        assignmentId={assignmentId}
        assignment={assignmentWithDecodedTemplate}
        submissionId={submissionId}
        username={username}
        submission={submission}
        isLoading={q.isPlaceholderData}
        submissionMode={
          (assignmentWithDecodedTemplate as { submissionMode?: unknown })
            ?.submissionMode
        }
      />
    </PageLayout>
  );
}
