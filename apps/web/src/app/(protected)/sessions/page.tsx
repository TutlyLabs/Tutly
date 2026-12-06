"use client";

import { MonitorSmartphone } from "lucide-react";

import { EmptyState } from "@tutly/ui/empty-state";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import Sessions from "./_components/Sessions";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

export default function SessionsPage() {
  const q = api.users.getUserSessions.useQuery();
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Sessions" />
        <Card>
          <EmptyState
            icon={<MonitorSmartphone />}
            title="Could not load your sessions"
            description="Refresh the page to try again."
          />
        </Card>
      </div>
    );
  }
  const { sessions, accounts, currentSessionId } = q.data;
  return (
    <Sessions
      sessions={sessions}
      accounts={accounts}
      currentSessionId={currentSessionId}
    />
  );
}
