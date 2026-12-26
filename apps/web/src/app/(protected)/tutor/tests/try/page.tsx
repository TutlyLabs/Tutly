"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { PageLayout } from "@/components/PageLayout";
import { useCan } from "@/lib/permissions/client";

const TryPage = dynamic(() => import("@/components/timed-test/setup/TryPage"));

export default function TryTestPage() {
  const testId = useSearchParams().get("id");
  const canEdit = useCan("assignment", "update");
  if (!testId || !canEdit) return <Navigate to="/tutor/tests" />;
  return (
    <PageLayout
      hideHeader
      hideSidebar
      hideCrisp
      className="look:!mt-0 look:!p-0 !p-0"
    >
      <TryPage key={testId} testId={testId} />
    </PageLayout>
  );
}
