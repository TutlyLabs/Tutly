"use client";

import { useRouter } from "next/navigation";

import { useCan } from "@/lib/permissions/client";
import { api } from "@/trpc/react";
import { TabRow } from "@tutly/ui/tab-row";

import { EVERYBODY } from "./hrefs";

export type CollegeTab = "running" | "older" | "people";

const HREFS: Record<CollegeTab, string> = {
  running: "/courses",
  older: "/courses?tab=older",
  people: EVERYBODY,
};

/** Courses and people of a college, on the first line of both pages. */
export function CollegeTabs({ value }: { value: CollegeTab }) {
  const router = useRouter();
  const canSeePeople = useCan("user", "create");
  const { data: courses } = api.staffCourses.list.useQuery();
  const { data: people } = api.people.everybody.useQuery(
    { limit: 1 },
    { enabled: canSeePeople, staleTime: 60_000 },
  );
  const older = courses?.filter(({ isOver }) => isOver).length ?? 0;
  const running = courses && courses.length - older;
  return (
    <TabRow<CollegeTab>
      label="Courses and people"
      tabs={[
        { name: "running", label: "Running", count: running },
        ...(older > 0 || value === "older"
          ? [{ name: "older" as const, label: "Older", count: older }]
          : []),
        ...(canSeePeople
          ? [
              {
                name: "people" as const,
                label: "Everybody",
                count: people?.counts.all,
              },
            ]
          : []),
      ]}
      value={value}
      onChange={(name) => router.push(HREFS[name])}
    />
  );
}
