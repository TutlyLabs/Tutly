"use client";

import { ProfileViewClient } from "@/components/profile/ProfileViewClient";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import { LoadError } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";

import { Portfolio } from "./Portfolio";
import { PrivateProfile } from "./PrivateProfile";

/** `children` is the page in the new look, rendered on the server. */
export function PublicProfile({
  address,
  children,
}: {
  address: string;
  children: React.ReactNode;
}) {
  return useLook() === "new" ? (
    children
  ) : (
    <ProfileViewClient username={address} />
  );
}

/** For the phone app, which has no server of its own. */
export function LoadedPortfolio({ address }: { address: string }) {
  const query = api.users.getPublicProfile.useQuery({ username: address });
  if (query.isPending) return <PortfolioSkeleton />;
  if (query.isError) return <LoadError onRetry={() => void query.refetch()} />;
  if ("isPrivate" in query.data) return <PrivateProfile />;
  return <Portfolio page={query.data} />;
}

export function PortfolioSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="flex items-center gap-4 md:gap-6">
        <Skeleton className="size-19 shrink-0 rounded-full md:size-28" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-7 w-52 max-w-full" />
          <Skeleton className="h-5 w-80 max-w-full" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
      </div>
      <Skeleton className="mt-14 h-6 w-20" />
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-3.5 py-4.5">
          <Skeleton className="size-11 rounded-[27%]" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
