"use client";

import { api } from "@/trpc/react";

export default function MenteeCount({
  courseId,
  mentorUsername,
}: {
  courseId: string;
  mentorUsername?: string;
}) {
  const { data } = api.statistics.countMentees.useQuery({
    courseId,
    mentorUsername,
  });

  return <>{data?.count ?? 0}</>;
}
