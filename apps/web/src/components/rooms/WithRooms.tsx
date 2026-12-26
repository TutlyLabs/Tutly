"use client";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { moduleEnabled } from "@tutly/auth/modules";
import { EmptyPage } from "@tutly/ui/empty-page";

/** Rooms are among students, where the college has them. */
export function WithRooms({ children }: { children: React.ReactNode }) {
  const { user } = useAuthSession();
  if (!useHasPlan())
    return (
      <EmptyPage thing="books" title="Only for students">
        Rooms belong to the students in them, and nobody else can open them.
      </EmptyPage>
    );
  if (!moduleEnabled(user?.organization, "rooms"))
    return (
      <EmptyPage thing="books" title="No rooms here">
        Your college has switched them off.
      </EmptyPage>
    );
  return children;
}
