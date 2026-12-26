"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { api } from "@/trpc/react";
import { LoadError } from "@tutly/ui/empty-state";

import type { TestServer } from "../session";
import { WriteSkeleton } from "../OpenTest";
import { WriteTest } from "../WriteTest";
import { editTestHref } from "./links";

/** Answers as the server would, and forgets everything. */
const nowhere = (startedAt: Date, endsAt: Date): TestServer => {
  const begin = performance.now();
  const saved = () =>
    Promise.resolve({
      state: "SAVED" as const,
      now: new Date(startedAt.getTime() + performance.now() - begin),
      endsAt,
      messages: [],
    });
  return {
    save: saved,
    handIn: saved,
    sendLate: () => Promise.reject(new Error("Nothing is handed in here")),
  };
};

/** The test as a student sees it. Nothing is stored and nobody sees it. */
export default function TryPage({ testId }: { testId: string }) {
  const router = useRouter();
  const { user } = useAuthSession();
  const { data, isError, refetch, isFetchedAfterMount } =
    api.papers.tryTest.useQuery(
      { testId },
      {
        staleTime: Infinity,
        refetchOnMount: "always",
        refetchOnWindowFocus: false,
      },
    );
  const paper = useMemo(
    () =>
      data && isFetchedAfterMount ? { ...data, startedAt: data.now } : null,
    [data, isFetchedAfterMount],
  );
  const server = useMemo(
    () =>
      paper && {
        keeper: { read: () => null, write: () => undefined },
        enter: () => Promise.reject(new Error("Nobody starts it here")),
        serverFor: () => nowhere(paper.now, paper.endsAt),
      },
    [paper],
  );
  if (!paper || !server)
    return isError ? (
      <LoadError onRetry={() => void refetch()} className="m-6" />
    ) : (
      <WriteSkeleton />
    );
  return (
    <WriteTest
      paper={paper}
      teacher={user?.name ?? "Your teacher"}
      server={server}
      isTrial
      onDone={() => router.push(editTestHref(testId))}
    />
  );
}
