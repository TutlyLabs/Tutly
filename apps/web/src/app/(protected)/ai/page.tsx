"use client";

import { runsCourses } from "@tutly/auth/roles";
import dynamic from "next/dynamic";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import { moduleEnabled } from "@tutly/auth/modules";

const Assistant = dynamic(() =>
  import("./_components/Assistant").then((m) => m.Assistant),
);
const AIChat = dynamic(() => import("./_components/AIChat"));

export default function AIPage() {
  const { user } = useAuthSession();
  const isNew = useLook() === "new";
  const aiQ = api.featureFlags.isEnabled.useQuery({ key: "ai_assistant" });

  if (!user || aiQ.isLoading) return isNew ? null : <PageLoader />;
  const isAllowed = moduleEnabled(user.organization, "assistant");
  if (!runsCourses(user.role) || !aiQ.data || !isAllowed) {
    return <Navigate to="/404" />;
  }
  if (isNew) return <Assistant />;

  return (
    <div className="h-[88vh] flex-1 overflow-hidden">
      <AIChat user={user} />
    </div>
  );
}
