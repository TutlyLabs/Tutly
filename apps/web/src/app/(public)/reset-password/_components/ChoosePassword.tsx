"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";

import { toast } from "@tutly/ui/toast";

import {
  NewPasswordField,
  passwordProblem,
  SignInForm,
} from "@/components/auth/fields";
import { RoundMark, WayIn } from "@/components/auth/WayIn";
import { authClient } from "@/server/auth/client";

export function ChoosePassword({
  token,
  onOld,
}: {
  token: string;
  onOld: () => void;
}) {
  const router = useRouter();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const save = async (values: FormData) => {
    const newPassword = values.get("password") as string;
    const wrong = passwordProblem(newPassword);
    setProblem(wrong);
    if (wrong) return;
    setBusy(true);
    const { error } = await authClient
      .resetPassword({ newPassword, token })
      .catch(() => ({ error: { status: 0, code: "", message: "" } }));
    setBusy(false);
    if (!error) {
      toast.done("Password changed", { detail: "Sign in with the new one." });
      router.push("/sign-in");
    } else if (error.code === "INVALID_TOKEN") onOld();
    else if (error.status === 429 && error.message) setProblem(error.message);
    else setProblem("Not saved. Check your connection and try again.");
  };

  return (
    <WayIn
      sign={
        <RoundMark>
          <KeyRound />
        </RoundMark>
      }
      title="Choose a new password"
      text="From now on you sign in with it, on every device."
      foot="A short sentence is easier to remember than one word with signs."
    >
      <SignInForm button="Save" isBusy={isBusy} onSubmit={save}>
        <NewPasswordField
          label="New password"
          name="password"
          problem={problem}
          autoFocus
        />
      </SignInForm>
    </WayIn>
  );
}
