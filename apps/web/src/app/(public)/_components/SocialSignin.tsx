"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { authClient } from "@/server/auth/client";
import { isNative } from "@/lib/native";
import Image from "next/image";

const NATIVE_OAUTH_BASE =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://learn.tutly.in";

interface SocialSigninProps {
  isGoogleSignInEnabled: boolean;
  isGithubSignInEnabled: boolean;
  isLoading?: boolean;
}

async function startSocialSignIn(provider: "google" | "github") {
  if (isNative()) {
    const url = new URL(`${NATIVE_OAUTH_BASE}/auth/native-oauth-start`);
    url.searchParams.set("provider", provider);
    url.searchParams.set("next", "/auth/post-login");
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: url.toString(), presentationStyle: "popover" });
    return;
  }

  await authClient.signIn.social({
    provider,
    callbackURL: "/auth/post-login",
  });
}

export function SocialSignin({
  isGoogleSignInEnabled,
  isGithubSignInEnabled,
  isLoading = false,
}: SocialSigninProps) {
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isGithubLoading, setIsGithubLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    try {
      setIsGoogleLoading(true);
      await startSocialSignIn("google");
    } catch (error) {
      toast.error("Failed to initiate Google sign in", {
        duration: 3000,
        position: "top-center",
      });
      console.error("Error during Google sign in:", error);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleGithubSignIn = async () => {
    try {
      setIsGithubLoading(true);
      await startSocialSignIn("github");
    } catch (error) {
      toast.error("Failed to initiate GitHub sign in", {
        duration: 3000,
        position: "top-center",
      });
      console.error("Error during GitHub sign in:", error);
    } finally {
      setIsGithubLoading(false);
    }
  };

  if (!isGoogleSignInEnabled && !isGithubSignInEnabled) {
    return null;
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="flex items-center gap-3">
        <span className="bg-border h-px flex-1" />
        <span className="text-muted-foreground text-xs">Or continue with</span>
        <span className="bg-border h-px flex-1" />
      </div>
      {isGoogleSignInEnabled && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full lg:h-10"
          onClick={handleGoogleSignIn}
          disabled={isGoogleLoading || isLoading}
        >
          {isGoogleLoading ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Image
              src="/integrations/google.png"
              alt=""
              width={18}
              height={18}
              className="size-[18px]"
            />
          )}
          {isGoogleLoading ? "Connecting…" : "Continue with Google"}
        </Button>
      )}
      {isGithubSignInEnabled && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full lg:h-10"
          onClick={handleGithubSignIn}
          disabled={isGithubLoading || isLoading}
        >
          {isGithubLoading ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Image
              src="/integrations/github.png"
              alt=""
              width={18}
              height={18}
              className="size-[18px] rounded-full bg-white"
            />
          )}
          {isGithubLoading ? "Connecting…" : "Continue with GitHub"}
        </Button>
      )}
    </div>
  );
}
