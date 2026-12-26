"use client";

import { useRouter } from "next/navigation";

import { ALL_WORK } from "@/components/teach/work-links";
import { useCan } from "@/lib/permissions/client";
import { TabRow } from "@tutly/ui/tab-row";

import { ALL_QUESTIONS, ALL_TESTS } from "../setup/links";

type Name = "work" | "tests" | "questions";

const HREFS: Record<Name, string> = {
  work: ALL_WORK,
  tests: ALL_TESTS,
  questions: ALL_QUESTIONS,
};

/** Three lists of the same kind: assignments, tests, and their questions. */
export function WorkTabs({
  value,
  tests,
  questions,
}: {
  value: Name;
  tests?: number;
  questions?: number;
}) {
  const router = useRouter();
  const canEdit = useCan("assignment", "update");
  return (
    <TabRow<Name>
      label="Assignments, tests and questions"
      value={value}
      tabs={[
        { name: "work", label: "Assignments" },
        { name: "tests", label: "Tests", count: tests || undefined },
        ...(canEdit
          ? [
              {
                name: "questions" as const,
                label: "Your questions",
                count: questions || undefined,
              },
            ]
          : []),
      ]}
      onChange={(name) => router.push(HREFS[name])}
    />
  );
}
