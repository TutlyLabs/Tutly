"use client";

import { useState } from "react";
import Image from "next/image";

import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import { otherServiceProblem } from "@/lib/auth/sign-in";
import { isNative } from "@/lib/native";
import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";
import { useCollege } from "./useCollege";

const NATIVE_OAUTH_BASE =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://learn.tutly.in";

type Provider = "google" | "github";

async function startSocialSignIn(provider: Provider) {
  if (isNative()) {
    const url = new URL(`${NATIVE_OAUTH_BASE}/auth/native-oauth-start`);
    url.searchParams.set("provider", provider);
    url.searchParams.set("next", "/auth/post-login");
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: url.toString(), presentationStyle: "popover" });
    return;
  }

  const { error } = await authClient.signIn.social({
    provider,
    callbackURL: "/auth/post-login",
    errorCallbackURL: "/sign-in",
  });
  if (error) throw new Error(error.message);
}

/** The ways in that are switched on, or nothing. */
export function SocialSignin({
  problem,
  onProblem,
}: {
  problem?: string;
  onProblem: (problem?: string) => void;
}) {
  const [isBusy, setBusy] = useState(false);
  const college = useCollege();
  const google = api.featureFlags.isEnabled.useQuery({ key: "google_sign_in" });
  const github = api.featureFlags.isEnabled.useQuery({ key: "github_sign_in" });

  const go = async (provider: Provider) => {
    onProblem(undefined);
    setBusy(true);
    try {
      await startSocialSignIn(provider);
    } catch {
      onProblem(otherServiceProblem("failed"));
    } finally {
      setBusy(false);
    }
  };

  const services = [
    (college?.hasGoogle ?? true) &&
      google.data && { id: "google" as const, name: "Google" },
    (college?.hasGitHub ?? true) &&
      github.data && { id: "github" as const, name: "GitHub" },
  ].filter((service) => !!service);
  // Nobody sees a button that is gone a moment later.
  if (college === undefined || services.length === 0) return null;

  return (
    <>
      <p className="text-muted-foreground before:bg-line after:bg-line my-0.5 flex items-center gap-3 text-[0.84375rem] before:h-px before:flex-1 after:h-px after:flex-1">
        or
      </p>
      {services.map(({ id, name }) => (
        <Button
          key={id}
          variant="secondary"
          size="lg"
          className="w-full"
          disabled={isBusy}
          onClick={() => void go(id)}
        >
          <Image
            src={`/integrations/${id}.png`}
            alt=""
            width={18}
            height={18}
            className={cn("rounded-full", id === "github" && "dark:invert")}
          />
          Continue with {name}
        </Button>
      ))}
      {problem && (
        <p
          role="alert"
          className="text-danger text-center text-[0.84375rem] text-balance"
        >
          {problem}
        </p>
      )}
    </>
  );
}
