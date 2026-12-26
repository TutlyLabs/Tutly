import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { EmptyState } from "@tutly/ui/empty-state";

/** Trackers are private: staff have none, and never see those of a student. */
export function OwnerOnly({ children }: { children: React.ReactNode }) {
  if (useHasPlan()) return children;
  return (
    <EmptyState
      className="mx-auto max-w-3xl"
      thing="books"
      title="Only for students"
    >
      Trackers belong to a student, and nobody else can open them.
    </EmptyState>
  );
}
