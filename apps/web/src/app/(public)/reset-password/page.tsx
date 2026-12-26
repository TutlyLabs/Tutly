"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

import { ChoosePassword } from "./_components/ChoosePassword";
import { ForgotPassword } from "./_components/ForgotPassword";
import { OldLink } from "./_components/OldLink";

export default function ResetPasswordPage() {
  const query = useSearchParams();
  const token = query.get("token");
  const [isOld, setOld] = useState(query.has("error"));
  const [isAskingAgain, setAskingAgain] = useState(false);

  if (isAskingAgain) return <ForgotPassword />;
  if (isOld) return <OldLink onAgain={() => setAskingAgain(true)} />;
  if (token) return <ChoosePassword token={token} onOld={() => setOld(true)} />;
  return <ForgotPassword />;
}
