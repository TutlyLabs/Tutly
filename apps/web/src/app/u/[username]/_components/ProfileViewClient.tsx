"use client";

import { api } from "@/trpc/react";
import { ProfileView } from "./ProfileView";
import { Lock, User } from "lucide-react";
import Link from "next/link";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";

export function ProfileViewClient({ username }: { username: string }) {
  const { data: profile, isLoading } = api.users.getPublicProfile.useQuery({
    username,
  });

  if (isLoading) return <ProfileSkeleton />;

  if (!profile) {
    return (
      <div className="bg-background flex min-h-dvh items-center justify-center p-4">
        <EmptyState
          icon={<User />}
          title="User not found"
          description={`No profile exists for @${username}.`}
          action={
            <Button asChild variant="outline">
              <Link href="/">Go home</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if ("isPrivate" in profile && profile.isPrivate) {
    return (
      <div className="bg-background flex min-h-dvh items-center justify-center p-4">
        <EmptyState
          icon={<Lock />}
          title="Private profile"
          description="This profile is only visible to its owner."
        />
      </div>
    );
  }

  return <ProfileView profile={profile} />;
}

function ProfileSkeleton() {
  return (
    <div className="bg-background min-h-dvh">
      <div className="bg-background border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 w-20" />
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6">
        <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <Skeleton className="size-[88px] shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-7 w-56 max-w-full" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-72 max-w-full" />
              <div className="flex gap-3 pt-1">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-28" />
              </div>
            </div>
            <Skeleton className="h-9 w-full sm:w-28" />
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="space-y-4">
            <SkeletonSection lines={3} />
            <SkeletonSection lines={2} chips />
            <SkeletonSection lines={2} />
            <SkeletonSection lines={3} chips />
          </aside>

          <div className="space-y-4">
            <div className="bg-card space-y-3 rounded-xl border p-4 shadow-xs sm:p-5">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-24 w-full" />
            </div>
            <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-5">
              <Skeleton className="mb-3 h-5 w-32" />
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-2 rounded-lg border p-4">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                ))}
              </div>
            </div>
            <SkeletonSection lines={3} card="lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

function SkeletonSection({
  lines = 2,
  chips,
  card,
}: {
  lines?: number;
  chips?: boolean;
  card?: "lg";
}) {
  return (
    <div
      className={`bg-card rounded-xl border p-4 shadow-xs sm:p-5 ${
        card === "lg" ? "space-y-3" : ""
      }`}
    >
      <Skeleton className="mb-3 h-5 w-24" />
      {chips ? (
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-6"
              style={{ width: `${40 + ((i * 13) % 50)}px` }}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {Array.from({ length: lines }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-3"
              style={{ width: `${100 - i * 15}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
