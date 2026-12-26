"use client";

import { useState } from "react";

import { hasPermission } from "@tutly/auth/access-control";
import { TabRow } from "@tutly/ui/tab-row";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import NoDataFound from "@/components/NoDataFound";
import { api } from "@/trpc/react";
import { CollegeForm } from "./_components/CollegeForm";
import { Features } from "./_components/Features";
import { Holidays } from "./_components/Holidays";
import { Rights } from "./_components/Rights";
import { SettingsState } from "./_components/SettingsState";
import { SignInWays } from "./_components/SignInWays";

const TABS = [
  { name: "college", label: "College" },
  { name: "sign-in", label: "Sign-in" },
  { name: "rights", label: "Rights" },
  { name: "holidays", label: "Holidays" },
  { name: "features", label: "Features" },
] as const;

type Tab = (typeof TABS)[number]["name"];

/** For whoever runs one college. The server asks for the same right. */
export default function CollegeSettingsPage() {
  const { user } = useAuthSession();
  const isAllowed = !!user && hasPermission(user.role, { college: ["update"] });
  const settings = api.college.settings.useQuery(undefined, {
    enabled: isAllowed,
  });
  const [tab, setTab] = useState<Tab>("college");

  if (user && !isAllowed) return <NoDataFound message="Not found" />;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <TabRow
        tabs={TABS}
        value={tab}
        onChange={setTab}
        label="Settings of your college"
      />
      {!settings.data ? (
        <SettingsState
          isFailed={settings.isError}
          onRetry={() => void settings.refetch()}
        />
      ) : tab === "college" ? (
        <CollegeForm settings={settings.data} />
      ) : tab === "sign-in" ? (
        <SignInWays modules={settings.data.modules} />
      ) : tab === "rights" ? (
        <Rights modules={settings.data.modules} />
      ) : tab === "holidays" ? (
        <Holidays />
      ) : (
        <Features modules={settings.data.modules} />
      )}
    </div>
  );
}
