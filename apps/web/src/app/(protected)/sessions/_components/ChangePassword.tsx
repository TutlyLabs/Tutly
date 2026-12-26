"use client";

import { useState } from "react";
import Link from "next/link";

import { Panel } from "@tutly/ui/panel";
import { toast } from "@tutly/ui/toast";

import {
  NewPasswordField,
  PasswordField,
  passwordProblem,
  SignInForm,
} from "@/components/auth/fields";
import { api } from "@/trpc/react";

const FIELD = "bg-background dark:bg-raised";

export function ChangePassword() {
  const utils = api.useUtils();
  const { data } = api.users.checkUserPassword.useQuery();
  // A new one empties the fields once the password is saved.
  const [turn, setTurn] = useState(0);
  const [problem, setProblem] = useState<{ now?: string; next?: string }>({});
  const change = api.users.changePassword.useMutation({
    onSuccess: async () => {
      setTurn((current) => current + 1);
      toast.saved("Password");
      await Promise.all([
        utils.users.checkUserPassword.invalidate(),
        utils.users.getUserSessions.invalidate(),
      ]);
    },
    onError: (error) => {
      if (error.data?.code === "FORBIDDEN")
        setProblem({ now: "This is not your password." });
      else if (error.data?.code === "TOO_MANY_REQUESTS")
        setProblem({ now: error.message });
      else toast.failed("change the password", error);
    },
  });
  const hasPassword = data?.isPasswordExists ?? true;

  const save = async (values: FormData) => {
    const oldPassword = (values.get("now") as string | null) ?? undefined;
    const password = values.get("next") as string;
    const wrong = {
      now:
        hasPassword && !oldPassword ? "Type the one you use now." : undefined,
      next: passwordProblem(password),
    };
    setProblem(wrong);
    if (wrong.now ?? wrong.next) return;
    await change
      .mutateAsync({ oldPassword, password, confirmPassword: password })
      .catch(() => undefined);
  };

  return (
    <Panel
      title={hasPassword ? "Change your password" : "Choose a password"}
      className="max-lg:mt-9"
    >
      <SignInForm
        key={turn}
        button="Save"
        size="default"
        isBusy={change.isPending || !data}
        onSubmit={save}
      >
        {hasPassword && (
          <PasswordField
            label="Now"
            name="now"
            autoComplete="current-password"
            className={FIELD}
            problem={problem.now}
            aside={
              <Link
                href="/reset-password"
                className="text-muted-foreground hover:text-foreground text-small relative after:absolute after:-inset-3"
              >
                Forgot it?
              </Link>
            }
          />
        )}
        <NewPasswordField
          label="New"
          name="next"
          className={FIELD}
          problem={problem.next}
        />
      </SignInForm>
      <p className="text-muted-foreground text-small mt-3 text-center text-balance">
        You stay signed in here. Everywhere else you are asked again.
      </p>
    </Panel>
  );
}
