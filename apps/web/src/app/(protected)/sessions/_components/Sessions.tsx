"use client";

import { HardDrive, Laptop, Monitor, Smartphone, Tablet } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";
import { extractDeviceLabel } from "@/utils/device";

const providers = [
  "credentials",
  // , "google"
];

type UserSessions = RouterOutputs["users"]["getUserSessions"];

type SessionsModalProps = {
  sessions: UserSessions["sessions"];
  accounts: UserSessions["accounts"];
  currentSessionId?: string | null;
};

export default function Sessions({
  sessions,
  accounts,
  currentSessionId,
}: SessionsModalProps) {
  const router = useRouter();
  const { mutate: deleteSession } = api.users.deleteSession.useMutation({
    onSuccess: () => {
      toast.success("Session deleted successfully");
      router.refresh();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete session");
    },
  });

  const handleDeleteSession = async (sessionId: string) => {
    try {
      deleteSession({ sessionId });
    } catch (error) {
      console.error("Failed to delete session:", error);
    }
  };

  const handleConnect = (provider: string) => {
    router.push(`/api/auth/signin/${provider}`);
  };

  const getDeviceIcon = (userAgent: string | null) => {
    if (!userAgent) return <HardDrive className="size-4" />;

    const ua = userAgent.toLowerCase();
    if (
      ua.includes("mobile") ||
      ua.includes("android") ||
      ua.includes("iphone")
    ) {
      return <Smartphone className="size-4" />;
    } else if (ua.includes("tablet") || ua.includes("ipad")) {
      return <Tablet className="size-4" />;
    } else if (
      ua.includes("windows") ||
      ua.includes("macintosh") ||
      ua.includes("linux")
    ) {
      return <Laptop className="size-4" />;
    }
    return <Monitor className="size-4" />;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sessions"
        description="Manage your active sessions and connected accounts."
      />
      <Tabs defaultValue="sessions" className="flex flex-col gap-4">
        <TabsList className="max-w-full self-start">
          <TabsTrigger value="sessions">Active sessions</TabsTrigger>
          <TabsTrigger value="connections">Connected accounts</TabsTrigger>
        </TabsList>

        <TabsContent value="sessions" className="mt-0">
          {sessions.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Monitor />}
                title="No active sessions"
                description="Devices you sign in on will appear here."
              />
            </Card>
          ) : (
            <Card className="divide-y overflow-hidden">
              {sessions.map((session) => {
                const isCurrentSession = session.id === currentSessionId;
                const deviceInfo = extractDeviceLabel(session.userAgent || "");

                return (
                  <div
                    key={session.id}
                    className="hover:bg-muted/60 flex items-center justify-between gap-3 p-4 transition-colors"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                        {getDeviceIcon(session.userAgent)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-foreground truncate text-sm font-medium">
                          {deviceInfo}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {isCurrentSession ? "This device" : "Active session"}
                        </p>
                      </div>
                    </div>
                    {isCurrentSession ? (
                      <Badge variant="success">Current</Badge>
                    ) : (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteSession(session.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </Card>
          )}
        </TabsContent>

        <TabsContent value="connections" className="mt-0">
          <Card className="divide-y overflow-hidden">
            {Object.entries(providers).map(([key, _]) => {
              if (key === "credentials") return null;
              const isConnected = accounts.some(
                (account) => account.providerId === key,
              );

              return (
                <div
                  key={key}
                  className="hover:bg-muted/60 flex items-center justify-between gap-3 p-4 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
                      <span className="text-xs font-semibold">
                        {key === "google" ? "G" : "GH"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm font-medium capitalize">
                        {key}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {isConnected ? "Connected" : "Not connected"}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant={isConnected ? "destructive" : "outline"}
                    size="sm"
                    onClick={() => !isConnected && handleConnect(key)}
                  >
                    {isConnected ? "Disconnect" : "Connect"}
                  </Button>
                </div>
              );
            })}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
