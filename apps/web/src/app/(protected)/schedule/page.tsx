"use client";

import dynamic from "next/dynamic";

import { useLook } from "@/lib/use-look";

import { ScheduleSkeleton } from "./_components/agenda/ScheduleSkeleton";

const Schedule = dynamic(
  () => import("./_components/agenda/Schedule").then((m) => m.Schedule),
  { loading: () => <ScheduleSkeleton /> },
);
const TodaySchedule = dynamic(() =>
  import("./_components/TodaySchedule").then((m) => m.TodaySchedule),
);

export default function SchedulePage() {
  return useLook() === "new" ? <Schedule /> : <TodaySchedule />;
}
