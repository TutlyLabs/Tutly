"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import Link from "next/link";

import { Button } from "@tutly/ui/button";

import { SignInForm, TextField, typed } from "@/components/auth/fields";
import { CollegeMark, RoundMark, WayIn } from "@/components/auth/WayIn";
import { authClient } from "@/server/auth/client";
import { Office } from "../../_components/Office";
import { useCollege } from "../../_components/useCollege";

export function ForgotPassword() {
  const college = useCollege();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();

  const send = async (values: FormData) => {
    const name = typed(values, "username");
    if (!name) {
      setProblem("Type your roll number or your email address.");
      return;
    }
    setProblem(undefined);
    setBusy(true);
    const { error } = await authClient
      .requestPasswordReset({ email: name, redirectTo: "/reset-password" })
      .catch(() => ({ error: { status: 0, message: "" } }));
    setBusy(false);
    if (!error) setSentTo(name);
    else if (error.status === 400) setProblem("This is not an email address.");
    else if (error.status === 429 && error.message) setProblem(error.message);
    else setProblem("Not sent. Check your connection and try again.");
  };

  if (sentTo)
    return (
      <WayIn
        sign={
          <RoundMark>
            <MailCheck />
          </RoundMark>
        }
        title="Look at your email"
        text={
          <span role="status">
            {sentTo.includes("@")
              ? `If ${sentTo} belongs to an account, a link is on its way.`
              : `If ${sentTo} has an email address, a link is on its way.`}{" "}
            It works for one hour.
          </span>
        }
        foot={
          <>
            Nothing after five minutes? Look in the spam folder, then ask{" "}
            {college?.contactEmail ? "the office" : "your college"}.
            <Office email={college?.contactEmail} />
          </>
        }
      >
        <Button asChild variant="secondary" size="lg" className="w-full">
          <Link href="/sign-in">Back to sign in</Link>
        </Button>
      </WayIn>
    );

  return (
    <WayIn
      sign={
        college === undefined ? (
          <span className="bg-panel rounded-box size-14" />
        ) : (
          <CollegeMark logo={college?.logo} />
        )
      }
      title="Forgot your password?"
      text="We send a link to the email address your college has."
      foot={
        <>
          No email address?{" "}
          {college?.contactEmail
            ? "The office makes you a new first password."
            : "Your college makes you a new first password."}
          <Office email={college?.contactEmail} />
        </>
      }
    >
      <SignInForm button="Send the link" isBusy={isBusy} onSubmit={send}>
        <TextField
          label="Roll number or email"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          problem={problem}
        />
      </SignInForm>
      <Button asChild variant="secondary" size="lg" className="-mt-1.5 w-full">
        <Link href="/sign-in">Back to sign in</Link>
      </Button>
    </WayIn>
  );
}
