"use client";

import { api } from "@/trpc/react";

export default function ClassCount({ courseId }: { courseId: string }) {
  const { data } = api.statistics.countClasses.useQuery({ courseId });

  return <>{data?.count ?? "–"}</>;
}
