"use client";

import { api } from "@/trpc/react";

import { ChartCard, ChartEmpty } from "./chart-card";

export function EvaluationStats({
  courseId,
  mentorUsername,
}: {
  courseId: string;
  mentorUsername?: string;
}) {
  const { data, isLoading } = api.statistics.getPiechartData.useQuery({
    courseId,
    mentorUsername,
  });

  if (isLoading || !data) {
    return null;
  }

  const completed = data[0] || 0;
  const total = (data[0] || 0) + (data[1] || 0);

  if (total === 0) {
    return (
      <ChartCard title="Evaluation" className="h-full min-h-[300px]">
        <ChartEmpty message="No submissions to evaluate yet" />
      </ChartCard>
    );
  }

  const averageScore = total > 0 ? Math.round((completed * 100) / total) : 0;

  return (
    <ChartCard
      title="Evaluation"
      className="h-full min-h-[300px]"
      contentClassName="flex flex-col justify-center gap-5"
    >
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-muted-foreground text-sm">Total submissions</span>
        <span className="text-2xl font-semibold tabular-nums">{total}</span>
      </div>
      <div className="border-t pt-5">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <span className="text-muted-foreground text-sm">Evaluation rate</span>
          <span className="text-2xl font-semibold tabular-nums">
            {averageScore}%
          </span>
        </div>
        <div className="bg-muted h-2 w-full overflow-hidden rounded-full">
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-500"
            style={{ width: `${averageScore}%` }}
          />
        </div>
        <p className="text-muted-foreground mt-2 text-xs">
          {completed} of {total} submissions evaluated
        </p>
      </div>
    </ChartCard>
  );
}
