"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@tutly/ui/card";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";

import { useLogout } from "@/hooks/use-logout";
import type { SessionUser } from "@/lib/auth";
import { clearBearerToken, setBearerToken } from "@/lib/bearer-token";
import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";

const SHORTEST = 8;
const LONGEST = 128;

/** Stands in for the whole app until a person has a password of their own. */
export function FirstPassword({
  user,
  isImpersonated,
}: {
  user: SessionUser;
  isImpersonated: boolean;
}) {
  if (isImpersonated) return <NotYet name={user.name} />;
  if (user.passwordState === "expired") return <Expired />;
  return <Choose user={user} />;
}

function Choose({ user }: { user: SessionUser }) {
  const router = useRouter();
  const logout = useLogout();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [isShown, setShown] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { mutateAsync: save } = api.users.setInitialPassword.useMutation({
    onError: (error) => {
      const status = error.data?.httpStatus ?? 500;
      setProblem(
        status < 500
          ? error.message
          : "Could not save the password. Please try again.",
      );
    },
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < SHORTEST) {
      setProblem(`Use at least ${SHORTEST} characters.`);
      return;
    }
    if (password !== again) {
      setProblem("The two passwords are not the same.");
      return;
    }
    setProblem(undefined);
    setBusy(true);
    try {
      await save({ newPassword: password });
    } catch {
      setBusy(false);
      return;
    }
    // Saving ends every session, so sign in again with the new password.
    clearBearerToken();
    const result = await authClient.signIn
      .username(
        { username: user.username, password, rememberMe: true },
        {
          onSuccess: ({ response }) => {
            const token = response.headers.get("set-auth-token");
            if (token) setBearerToken(token);
          },
        },
      )
      .catch(() => null);
    if (!result?.data) router.replace("/sign-in");
  };

  const type = isShown ? "text" : "password";
  return (
    <Page
      title="Choose your password"
      detail="You are in with your first password. From now on you use your own."
    >
      <form onSubmit={(event) => void submit(event)} className="grid gap-4">
        <input
          type="text"
          autoComplete="username"
          value={user.username}
          readOnly
          hidden
        />
        <div className="grid gap-2">
          <Label htmlFor="new-password">New password</Label>
          <div className="relative">
            <Input
              id="new-password"
              type={type}
              autoComplete="new-password"
              maxLength={LONGEST}
              className="pr-10"
              value={password}
              disabled={isBusy}
              onChange={(event) => setPassword(event.target.value)}
              aria-describedby="new-password-rule"
              autoFocus
              required
            />
            <button
              type="button"
              onClick={() => setShown(!isShown)}
              className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 grid w-10 place-items-center"
              aria-label={isShown ? "Hide the password" : "Show the password"}
            >
              {isShown ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          <p id="new-password-rule" className="text-muted-foreground text-sm">
            At least {SHORTEST} characters.
          </p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="same-password">The same once more</Label>
          <Input
            id="same-password"
            type={type}
            autoComplete="new-password"
            maxLength={LONGEST}
            value={again}
            disabled={isBusy}
            onChange={(event) => setAgain(event.target.value)}
            required
          />
        </div>
        {problem && (
          <p role="alert" className="text-destructive text-sm">
            {problem}
          </p>
        )}
        <Button type="submit" className="h-10 w-full" disabled={isBusy}>
          {isBusy && <Loader2 className="size-4 animate-spin" />}
          Save and continue
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          disabled={isBusy}
          onClick={() => void logout()}
        >
          Sign out
        </Button>
      </form>
    </Page>
  );
}

function Expired() {
  const logout = useLogout();
  return (
    <Page
      title="This password has run out"
      detail="A first password works for 30 days. Ask your college for a new one, everything else is still here."
    >
      <Button className="h-10 w-full" onClick={() => void logout()}>
        Sign out
      </Button>
    </Page>
  );
}

/** Staff looking at Tutly as somebody must never choose that password. */
function NotYet({ name }: { name: string }) {
  const [isFailed, setFailed] = useState(false);
  const goBack = async () => {
    setFailed(false);
    const { error } = await authClient.admin.stopImpersonating();
    if (error) setFailed(true);
    else window.location.reload();
  };
  return (
    <Page
      title={`${name} has not signed in yet`}
      detail="You can see Tutly as this person once they have chosen their own password."
    >
      <Button className="h-10 w-full" onClick={() => void goBack()}>
        Back to your account
      </Button>
      {isFailed && (
        <p role="alert" className="text-destructive mt-3 text-sm">
          That did not work. Please try again.
        </p>
      )}
    </Page>
  );
}

function Page({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="bg-card/95 w-full max-w-[400px] border shadow-xl">
        <CardHeader className="space-y-2 text-center">
          <Image
            src="/icon.png"
            alt="Tutly"
            width={56}
            height={56}
            priority
            className="mx-auto h-14 w-14 rounded-2xl shadow-md"
          />
          <CardTitle className="text-2xl font-semibold tracking-tight text-balance">
            <h1>{title}</h1>
          </CardTitle>
          <p className="text-muted-foreground text-sm text-balance">{detail}</p>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}
