"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@tutly/ui/card";
import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { authClient } from "@/server/auth/client";

const SCOPE_LABELS: Record<string, string> = {
  openid: "Confirm your identity",
  profile: "View your name and profile picture",
  email: "View your email address",
  offline_access: "Stay connected when you are not using it",
};

export default function OAuthConsentPage() {
  const { user, isPending } = useAuthSession();
  const [query, setQuery] = useState<URLSearchParams | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<"allow" | "deny" | null>(null);

  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search));
  }, []);

  const clientId = query?.get("client_id") ?? null;
  const scopes = (query?.get("scope") ?? "").split(" ").filter(Boolean);

  useEffect(() => {
    if (!user || !clientId) return;
    void authClient.oauth2
      .publicClient({ query: { client_id: clientId } })
      .then(({ data }) => setClientName(data?.client_name ?? null));
  }, [user, clientId]);

  const respond = async (accept: boolean) => {
    setSubmitting(accept ? "allow" : "deny");
    const { error } = await authClient.oauth2.consent({ accept });
    if (error) {
      toast.error(error.message ?? "Could not complete authorization", {
        position: "top-center",
      });
      setSubmitting(null);
    }
  };

  if (isPending || !query) return <PageLoader />;
  if (!user) return <Navigate to={`/sign-in?${query.toString()}`} />;

  const appName = clientName ?? "An application";

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="bg-card/95 w-full max-w-[420px] border shadow-xl">
        <CardHeader className="space-y-2 text-center">
          <CardTitle className="text-foreground text-xl font-semibold">
            Authorize {appName}
          </CardTitle>
          <p className="text-muted-foreground text-sm">
            {appName} wants to access your Tutly account
            {user.email ? ` (${user.email})` : ""}.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {scopes.length > 0 && (
            <ul className="text-foreground/90 list-disc space-y-1 pl-5 text-sm">
              {scopes.map((scope) => (
                <li key={scope}>{SCOPE_LABELS[scope] ?? scope}</li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground text-xs">
            It can act on your behalf with the same permissions as your account.
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              disabled={submitting !== null}
              onClick={() => respond(false)}
            >
              {submitting === "deny" && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Deny
            </Button>
            <Button
              className="flex-1"
              disabled={submitting !== null}
              onClick={() => respond(true)}
            >
              {submitting === "allow" && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Allow
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
