"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";

const TestPage = dynamic(() => import("@/components/timed-test/TestPage"), {
  loading: () => <PageLoader />,
});

export default function TestDetailPage() {
  const { user } = useAuthSession();
  const id = useSearchParams().get("id");
  if (!id || (user && user.role !== "STUDENT"))
    return <Navigate to="/assignments" />;
  return user && <TestPage key={id} testId={id} userId={user.id} />;
}
