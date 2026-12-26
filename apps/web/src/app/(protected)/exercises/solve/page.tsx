"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { PageLayout } from "@/components/PageLayout";

import { SolveSkeleton } from "./_components/SolveSkeleton";

const SolvePage = dynamic(() => import("./_components/SolvePage"), {
  loading: () => <SolveSkeleton />,
});

export default function ExerciseSolvePage() {
  const { user } = useAuthSession();
  const id = useSearchParams().get("id");
  if (!id) return <Navigate to="/assignments" />;
  return (
    <PageLayout
      hideHeader
      hideSidebar
      hideCrisp
      className="look:!p-0 overflow-hidden !p-0"
    >
      {user ? <SolvePage id={id} /> : <SolveSkeleton />}
    </PageLayout>
  );
}
