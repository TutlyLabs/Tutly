"use client";

import { Plug } from "lucide-react";
import { EmptyState } from "@tutly/ui/empty-state";
import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { PageHeader } from "@tutly/ui/page-header";
import { SandboxIntegration } from "./_components/Sandbox";
import { ZoomIntegration } from "./_components/Zoom";
import { GithubIntegration } from "./_components/Github";
import { GoogleIntegration } from "./_components/Google";
import { GeminiIntegration } from "./_components/Gemini";
import { WorkspaceProvidersIntegration } from "./_components/WorkspaceProviders";

export default function IntegrationsPage() {
  const { user } = useAuthSession();
  const integrationsEnabledQ = api.featureFlags.isEnabled.useQuery({
    key: "integrations_tab",
  });
  const aiEnabledQ = api.featureFlags.isEnabled.useQuery({
    key: "ai_assistant",
  });
  const workspaceProvidersEnabledQ = api.featureFlags.isEnabled.useQuery({
    key: "workspace_providers",
  });
  const featuresQ = api.oauth.getFlagPayload.useQuery({
    key: "integrations_tab",
  });
  const accountsQ = api.oauth.getAccounts.useQuery();

  if (!user || integrationsEnabledQ.isLoading) return <PageLoader />;
  if (!integrationsEnabledQ.data) return <Navigate to="/" />;
  if (featuresQ.isLoading || accountsQ.isLoading) return <PageLoader />;

  const features = featuresQ.data ?? {};
  const accounts = accountsQ.data;
  const hasIntegrations = Boolean(
    workspaceProvidersEnabledQ.data ||
      features.codesandbox ||
      features.zoom ||
      features.github ||
      features.google ||
      (features.gemini && aiEnabledQ.data),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Integrations"
        description="Connect the tools and services you use with Tutly."
      />

      {!hasIntegrations && (
        <div className="bg-card rounded-xl border shadow-xs">
          <EmptyState
            icon={<Plug />}
            title="No integrations available"
            description="Your organisation has not enabled any integrations yet."
          />
        </div>
      )}

      <div className="flex flex-col gap-4">
        {workspaceProvidersEnabledQ.data && <WorkspaceProvidersIntegration />}

        {features.codesandbox && (
          <SandboxIntegration sandbox={accounts?.sandbox} />
        )}
        {features.zoom && <ZoomIntegration zoom={accounts?.zoom} />}
        {features.github && <GithubIntegration github={accounts?.github} />}
        {features.google && <GoogleIntegration google={accounts?.google} />}
        {features.gemini && aiEnabledQ.data && (
          <GeminiIntegration gemini={accounts?.gemini} />
        )}
      </div>
    </div>
  );
}
