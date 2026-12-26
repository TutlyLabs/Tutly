"use client";

import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { EmptyPage } from "@tutly/ui/empty-page";

import FocusPage from "./_components/FocusPage";

export default function Page() {
  if (useHasPlan()) return <FocusPage />;
  return (
    <EmptyPage thing="books" title="Only for students">
      The timer belongs to a student, and nobody else can open it.
    </EmptyPage>
  );
}
