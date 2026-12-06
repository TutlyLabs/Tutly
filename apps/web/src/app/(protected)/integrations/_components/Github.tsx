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

export const GithubIntegration = ({
  github,
}: {
  github?: Account | undefined;
}) => {
  const [isUnlinking, setIsUnlinking] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const router = useRouter();

  const handleUnlink = async () => {
    setIsUnlinking(true);
    try {
      if (!github) return;
      await authClient.unlinkAccount({ accountId: github.id });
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
        provider: "github",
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

  const avatar = "/integrations/github.png";
  const displayName = github?.accountId || "GitHub Account";

  return (
    <Accordion
      type="single"
      collapsible
      className="bg-card w-full rounded-xl border shadow-xs"
    >
      <AccordionItem value="github">
        <AccordionTrigger className="items-center px-4 py-3 hover:no-underline sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/integrations/github.png"
              alt="github"
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-full bg-white"
            />
            <span className="text-foreground truncate text-sm font-semibold">
              GitHub
            </span>
            <Badge variant={github ? "success" : "muted"}>
              {github ? "Connected" : "Not connected"}
            </Badge>
          </div>
        </AccordionTrigger>
        <AccordionContent className="px-4 sm:px-5">
          <div className="flex flex-col gap-4">
            {github ? (
              <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Image
                    src={avatar}
                    alt="github avatar"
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
                  {isLinking ? "Linking…" : "Link GitHub"}
                </Button>
              </div>
            )}
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
};
