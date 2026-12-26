import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { EmptyPage } from "@tutly/ui/empty-page";

/** Own courses are private: staff have none, and never see those of a student. */
export function OwnerOnly({ children }: { children: React.ReactNode }) {
  if (useHasPlan()) return children;
  return (
    <EmptyPage thing="books" title="Only for students">
      An own course belongs to a student, and nobody else can open it.
    </EmptyPage>
  );
}
