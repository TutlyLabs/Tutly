"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { PageLayout } from "@/components/PageLayout";

const OpenTest = dynamic(() => import("@/components/timed-test/OpenTest"));

export default function WriteTestPage() {
  const { user } = useAuthSession();
  const id = useSearchParams().get("id");
  if (!id || (user && user.role !== "STUDENT"))
    return <Navigate to="/assignments" />;
  return (
    <PageLayout
      hideHeader
      hideSidebar
      hideCrisp
      className="look:!p-0 look:!mt-0 !p-0"
    >
      {user && <OpenTest key={id} testId={id} userId={user.id} />}
    </PageLayout>
  );
}
