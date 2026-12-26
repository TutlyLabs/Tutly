"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  PasswordField,
  SignInForm,
  TextField,
  typed,
} from "@/components/auth/fields";
import { CollegeMark, WayIn } from "@/components/auth/WayIn";
import {
  otherServiceProblem,
  signInProblem,
  signInWithPassword,
} from "@/lib/auth/sign-in";
import { authClient } from "@/server/auth/client";
import { SocialSignin } from "./SocialSignin";
import { useCollege } from "./useCollege";

export function SignIn() {
  const router = useRouter();
  const college = useCollege();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ name?: string; password?: string }>(
    {},
  );
  const [refusal, setRefusal] = useState<string>();

  useEffect(() => {
    const url = new URL(window.location.href);
    const error = url.searchParams.get("error");
    if (!error) return;
    setRefusal(otherServiceProblem(error));
    url.searchParams.delete("error");
    window.history.replaceState({}, "", url.toString());
  }, []);

  const signIn = async (values: FormData) => {
    const name = typed(values, "username");
    const password = values.get("password") as string;
    if (!name || !password) {
      setProblem(
        name
          ? { password: "Type your password." }
          : { name: "Type your roll number or your email address." },
      );
      return;
    }
    setProblem({});
    setRefusal(undefined);
    setBusy(true);
    try {
      const { data, error } = await signInWithPassword(name, password);
      if (!data) {
        setProblem({ password: signInProblem(name, error) });
        return;
      }
      // In the middle of a request by another program the answer leads back there.
      if ("redirect" in data && data.redirect) return;
      const { data: session, error: noAnswer } = await authClient.getSession();
      if (!session?.user && !noAnswer) {
        setProblem({ password: "This account is closed. Ask your college." });
        return;
      }
      router.push("/dashboard");
    } catch {
      setProblem({ password: signInProblem(name) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <WayIn
      sign={
        college === undefined ? (
          <span className="bg-panel rounded-box size-14" />
        ) : (
          <CollegeMark logo={college?.logo} />
        )
      }
      title={
        college === undefined ? (
          <span className="bg-panel rounded-chip inline-block h-7 w-44 align-bottom" />
        ) : (
          (college?.name ?? "Sign in")
        )
      }
      text={
        college
          ? "Sign in to Tutly"
          : "Your courses, work and attendance in one place."
      }
      foot="First time here? Your first password is on the slip from your college."
    >
      <SignInForm button="Sign in" isBusy={isBusy} onSubmit={signIn}>
        <TextField
          label="Roll number or email"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          problem={problem.name}
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          problem={problem.password}
          aside={
            <Link
              href="/reset-password"
              className="text-muted-foreground hover:text-foreground relative text-[0.90625rem] after:absolute after:-inset-3"
            >
              Forgot it?
            </Link>
          }
        />
      </SignInForm>
      <SocialSignin problem={refusal} onProblem={setRefusal} />
    </WayIn>
  );
}
