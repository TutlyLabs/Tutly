"use client";

import { Check, Loader2 } from "lucide-react";
import Image from "next/image";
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
    <div className="bg-background flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-4 p-5 sm:p-6">
          <Image
            src="/logo-with-bg.png"
            alt="Tutly"
            width={40}
            height={40}
            className="size-10 rounded-lg border"
          />
          <div className="space-y-1.5">
            <CardTitle className="text-foreground text-xl leading-tight font-semibold">
              Authorize {appName}
            </CardTitle>
            <p className="text-muted-foreground text-sm">
              {appName} wants to access your Tutly account
              {user.email ? ` (${user.email})` : ""}.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-0 sm:p-6 sm:pt-0">
          {scopes.length > 0 && (
            <ul className="divide-y rounded-lg border text-sm">
              {scopes.map((scope) => (
                <li
                  key={scope}
                  className="flex items-start gap-2.5 px-3 py-2.5"
                >
                  <Check className="text-success mt-0.5 size-4 shrink-0" />
                  <span className="text-foreground min-w-0 break-words">
                    {SCOPE_LABELS[scope] ?? scope}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground text-xs">
            It can act on your behalf with the same permissions as your account.
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="h-11 flex-1 sm:h-9"
              disabled={submitting !== null}
              onClick={() => respond(false)}
            >
              {submitting === "deny" && <Loader2 className="animate-spin" />}
              Deny
            </Button>
            <Button
              className="h-11 flex-1 sm:h-9"
              disabled={submitting !== null}
              onClick={() => respond(true)}
            >
              {submitting === "allow" && <Loader2 className="animate-spin" />}
              Allow
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
