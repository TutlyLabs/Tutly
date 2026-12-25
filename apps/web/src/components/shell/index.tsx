"use client";

import dynamic from "next/dynamic";

import { AppShellSkeleton } from "@/components/loader/Skeletons";
import { currentLook, useLook } from "@/lib/use-look";

import type { ShellProps } from "./Shell";
import { ShellSkeleton } from "./ShellSkeleton";

const load = {
  today: () => import("@/components/sidebar/TodayShell"),
  new: () => import("./Shell"),
};

// Fetched next to the session request, so neither look waits for its frame.
if (typeof window !== "undefined") void load[currentLook()]();

const TodayShell = dynamic(() => load.today().then((m) => m.TodayShell), {
  loading: () => <AppShellSkeleton />,
});
const NewShell = dynamic(() => load.new().then((m) => m.Shell), {
  loading: () => <ShellSkeleton />,
});

export function AppShell(props: ShellProps) {
  return useLook() === "new" ? (
    <NewShell {...props} />
  ) : (
    <TodayShell {...props} />
  );
}

export function AppShellLoading() {
  return useLook() === "new" ? <ShellSkeleton /> : <AppShellSkeleton />;
}
