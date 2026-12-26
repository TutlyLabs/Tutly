"use client";

import { useHeading } from "@/components/shell/heading";
import { ChangePassword } from "./_components/ChangePassword";
import { Devices } from "./_components/Devices";
import { OtherWaysIn } from "./_components/OtherWaysIn";
import { Programs } from "./_components/Programs";

export default function SignInSettingsPage() {
  useHeading("Sign-in", "/dashboard");
  return (
    <div className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10">
      <div className="[&>section:first-child]:mt-0">
        <Devices />
        <OtherWaysIn />
        <Programs />
      </div>
      <ChangePassword />
    </div>
  );
}
