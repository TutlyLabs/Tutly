"use client";

import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { EmptyPage } from "@tutly/ui/empty-page";

import WeekPage from "./_components/WeekPage";

export default function Page() {
  if (useHasPlan()) return <WeekPage />;
  return (
    <EmptyPage thing="books" title="Only for students">
      The card belongs to a student, and nobody else can open it.
    </EmptyPage>
  );
}
