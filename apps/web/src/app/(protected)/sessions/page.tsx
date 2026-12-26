"use client";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { useHeading } from "@/components/shell/heading";
import { Panel } from "@tutly/ui/panel";
import { ChangePassword } from "./_components/ChangePassword";
import { Devices } from "./_components/Devices";
import { OtherWaysIn } from "./_components/OtherWaysIn";
import { Programs } from "./_components/Programs";

export default function SignInSettingsPage() {
  useHeading("Sign-in", "/dashboard");
  const { user, session } = useAuthSession();
  const isViewing = Boolean(
    (session as { impersonatedBy?: string } | null)?.impersonatedBy,
  );
  return (
    <div className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10">
      <div className="[&>section:first-child]:mt-0">
        <Devices isViewing={isViewing} />
        <OtherWaysIn isViewing={isViewing} />
        <Programs isViewing={isViewing} />
      </div>
      {isViewing ? (
        <Panel title="Only to look at" className="max-lg:mt-9">
          <p className="text-muted-foreground">
            {user?.name} decides about their devices, programs and password.
          </p>
        </Panel>
      ) : (
        <ChangePassword />
      )}
    </div>
  );
}
