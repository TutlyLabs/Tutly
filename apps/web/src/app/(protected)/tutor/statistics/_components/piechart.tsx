"use client";

import { Cell, Label, Pie, PieChart } from "recharts";
import { api } from "@/trpc/react";
import type { ChartConfig } from "@tutly/ui/chart";
import { ChartContainer } from "@tutly/ui/chart";

import { ChartCard, ChartEmpty } from "./chart-card";

const chartConfig = {
  evaluated: {
    label: "Evaluated",
    color: "var(--chart-2)",
  },
  unreviewed: {
    label: "Unreviewed",
    color: "var(--chart-3)",
  },
  unsubmitted: {
    label: "Unsubmitted",
    color: "var(--chart-5)",
  },
} satisfies ChartConfig;

const COLORS = [
  "var(--color-evaluated)",
  "var(--color-unreviewed)",
  "var(--color-unsubmitted)",
];

export function Piechart({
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

  const chartData = [
    { name: "Evaluated", value: data[0] || 0 },
    { name: "Unreviewed", value: data[1] || 0 },
    { name: "Unsubmitted", value: data[2] || 0 },
  ];

  const total = chartData.reduce((sum, entry) => sum + entry.value, 0);

  if (total === 0) {
    return (
      <ChartCard title="Assignments">
        <ChartEmpty message="No assignment data yet" />
      </ChartCard>
    );
  }

  return (
    <ChartCard title="Assignments" contentClassName="flex flex-col gap-3">
      <ChartContainer config={chartConfig} className="min-h-0 w-full flex-1">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={75}
            paddingAngle={2}
            labelLine={false}
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index]} />
            ))}
            <Label
              value={total.toString()}
              position="center"
              dy={-6}
              className="fill-foreground text-xl font-semibold"
            />
            <Label
              value="Total"
              position="center"
              dy={14}
              className="fill-muted-foreground text-xs"
            />
          </Pie>
        </PieChart>
      </ChartContainer>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
        {chartData.map((entry, index) => (
          <div
            key={entry.name}
            className="text-muted-foreground inline-flex items-center gap-1.5"
          >
            <span
              className="inline-block size-2 rounded-full"
              style={{ backgroundColor: COLORS[index] }}
            />
            <span>{entry.name}</span>
            <span className="text-foreground font-medium tabular-nums">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </ChartCard>
  );
}
