"use client";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { Badges, BadgesSkeleton } from "@/components/badges/Badges";
import { EmptyState } from "@tutly/ui/empty-state";
import { useFeatures } from "@/lib/use-feature";

export default function BadgesPage() {
  const { user } = useAuthSession();
  const { isPending, has } = useFeatures();
  if (!user || isPending) return <BadgesSkeleton />;
  if (!has("engagement.badges")) {
    return (
      <EmptyState thing="hourglass" title="No badges here yet">
        Your college has not switched them on.
      </EmptyState>
    );
  }
  return <Badges user={user} />;
}
