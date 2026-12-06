"use client";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { PageHeader } from "@tutly/ui/page-header";
import AIChat from "./_components/AIChat";

export default function AIPage() {
  const { user } = useAuthSession();
  const aiQ = api.featureFlags.isEnabled.useQuery({ key: "ai_assistant" });

  if (!user || aiQ.isLoading) return <PageLoader />;
  if (user.role !== "INSTRUCTOR" || !aiQ.data) return <Navigate to="/404" />;

  return (
    <div className="flex h-[88vh] flex-col gap-6">
      <PageHeader
        title="AI assistant"
        description="Ask questions about your courses, students and submissions in plain language."
      />
      <div className="bg-card min-h-0 flex-1 overflow-hidden rounded-xl border shadow-xs">
        <AIChat user={user} />
      </div>
    </div>
  );
}
