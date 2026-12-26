"use client";

import { useState } from "react";
import { Eye, KeyRound, Mail } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import { useLogout } from "@/hooks/use-logout";
import type { SessionUser } from "@/lib/auth";
import { signInWithPassword } from "@/lib/auth/sign-in";
import { clearBearerToken } from "@/lib/bearer-token";
import { firstName } from "@/lib/first-name";
import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";
import { NewPasswordField, passwordProblem, SignInForm } from "./fields";
import { RoundMark, WayIn } from "./WayIn";

/** Stands in for the whole app until a person has a password of their own. */
export function FirstPassword({
  user,
  isImpersonated,
}: {
  user: SessionUser;
  isImpersonated: boolean;
}) {
  if (isImpersonated) return <NotYet name={user.name} />;
  if (user.passwordState === "expired") return <Expired user={user} />;
  return <Choose user={user} />;
}

function Choose({ user }: { user: SessionUser }) {
  const router = useRouter();
  const logout = useLogout();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { mutateAsync: save } = api.users.setInitialPassword.useMutation({
    onError: (error) => {
      const status = error.data?.httpStatus ?? 500;
      setProblem(
        status < 500
          ? error.message
          : "Not saved. Check your connection and try again.",
      );
    },
  });

  const submit = async (values: FormData) => {
    const password = values.get("password") as string;
    const wrong = passwordProblem(password);
    setProblem(wrong);
    if (wrong) return;
    setBusy(true);
    try {
      await save({ newPassword: password });
    } catch {
      setBusy(false);
      return;
    }
    // Saving ends every session, so sign in again with the new password.
    clearBearerToken();
    const result = await signInWithPassword(user.username, password).catch(
      () => null,
    );
    if (!result?.data) router.replace("/sign-in");
  };

  return (
    <WayIn
      sign={<PersonAvatar accountId={user.id} src={user.image} size={56} />}
      title={`Hello ${firstName(user.name)}`}
      text="Choose your own password. After that the one from the slip stops working."
      foot="A short sentence is easier to remember than one word with signs."
    >
      <SignInForm button="Save and start" isBusy={isBusy} onSubmit={submit}>
        <input
          type="text"
          autoComplete="username"
          value={user.username}
          readOnly
          hidden
        />
        <NewPasswordField
          label="New password"
          name="password"
          problem={problem}
          autoFocus
        />
      </SignInForm>
      <Button
        variant="secondary"
        size="lg"
        className="-mt-1.5 w-full"
        disabled={isBusy}
        onClick={() => void logout()}
      >
        Sign out
      </Button>
    </WayIn>
  );
}

function Expired({ user }: { user: SessionUser }) {
  const logout = useLogout();
  const office = user.organization?.contactEmail;
  return (
    <WayIn
      sign={
        <RoundMark>
          <KeyRound />
        </RoundMark>
      }
      title="This first password is too old"
      text="It worked for 30 days. Your college can make you a new one in a minute."
      foot={office}
    >
      {office && (
        <Button asChild size="lg" className="w-full">
          <a href={`mailto:${office}`}>
            <Mail />
            Write to the office
          </a>
        </Button>
      )}
      <Button
        variant={office ? "secondary" : "default"}
        size="lg"
        className={office ? "-mt-1.5 w-full" : "w-full"}
        onClick={() => void logout()}
      >
        Back to sign in
      </Button>
    </WayIn>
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
    <WayIn
      sign={
        <RoundMark>
          <Eye />
        </RoundMark>
      }
      title={`${name} has not signed in yet`}
      text="You can see Tutly as this person once they have chosen their own password."
    >
      <Button size="lg" className="w-full" onClick={() => void goBack()}>
        Back to your account
      </Button>
      {isFailed && (
        <p role="alert" className="text-danger text-center text-[0.84375rem]">
          That did not work. Try again.
        </p>
      )}
    </WayIn>
  );
}
