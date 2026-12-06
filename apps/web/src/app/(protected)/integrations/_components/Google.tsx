"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@tutly/ui/accordion";
import { authClient } from "@/server/auth/client";
import type { Account } from "@tutly/db/browser";
import Image from "next/image";

export const GoogleIntegration = ({
  google,
}: {
  google?: Account | undefined;
}) => {
  const [isUnlinking, setIsUnlinking] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const router = useRouter();

  const handleUnlink = async () => {
    setIsUnlinking(true);
    try {
      if (!google) return;
      await authClient.unlinkAccount({ accountId: google.id });
      router.refresh();
    } catch (error) {
      console.error("Failed to unlink account:", error);
    } finally {
      setIsUnlinking(false);
    }
  };

  const handleLink = async () => {
    setIsLinking(true);
    try {
      const result = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/integrations",
      });

      if (result.data && "url" in result.data) {
        window.open(result.data.url, "_blank");
      } else {
        throw new Error("Failed to get OAuth URL");
      }
    } catch (error) {
      console.error("Failed to link account:", error);
    } finally {
      setIsLinking(false);
    }
  };

  const avatar = "/integrations/google.png";
  const displayName = google?.providerId || "Google Account";

  return (
    <Accordion
      type="single"
      collapsible
      className="bg-card w-full rounded-xl border shadow-xs"
    >
      <AccordionItem value="google">
        <AccordionTrigger className="items-center px-4 py-3 hover:no-underline sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/integrations/google.png"
              alt="google"
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-full"
            />
            <span className="text-foreground truncate text-sm font-semibold">
              Google
            </span>
            <Badge variant={google ? "success" : "muted"}>
              {google ? "Connected" : "Not connected"}
            </Badge>
          </div>
        </AccordionTrigger>
        <AccordionContent className="px-4 sm:px-5">
          <div className="flex flex-col gap-4">
            {google ? (
              <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Image
                    src={avatar}
                    alt="google avatar"
                    width={28}
                    height={28}
                    className="size-7 shrink-0 rounded-full border"
                  />
                  <span className="text-foreground truncate font-mono text-sm">
                    {displayName}
                  </span>
                </div>
                <Button
                  onClick={handleUnlink}
                  disabled={isUnlinking}
                  variant="outline"
                  size="sm"
                >
                  {isUnlinking ? "Unlinking…" : "Unlink"}
                </Button>
              </div>
            ) : (
              <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border p-3">
                <span className="text-muted-foreground text-sm">
                  No account linked yet.
                </span>
                <Button onClick={handleLink} disabled={isLinking} size="sm">
                  {isLinking ? "Linking…" : "Link Google"}
                </Button>
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
};
