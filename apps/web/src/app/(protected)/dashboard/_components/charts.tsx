"use client";

import * as React from "react";
import { Label, Pie, PieChart } from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@tutly/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@tutly/ui/chart";

export default function Component({
  notSubmitted,
  submitted,
}: {
  notSubmitted: number;
  submitted: number;
}) {
  const chartData = [
    {
      status: "Submitted",
      assignments: submitted,
      fill: "var(--chart-1)",
    },
    {
      status: "Not submitted",
      assignments: notSubmitted,
      fill: "var(--chart-3)",
    },
  ];

  const chartConfig = {
    assignments: {
      label: "Assignments",
    },
    submitted: {
      label: "Submitted",
      color: "var(--chart-1)",
    },
    notSubmitted: {
      label: "Not submitted",
      color: "var(--chart-3)",
    },
  } satisfies ChartConfig;

  const totalAssignments = React.useMemo(() => {
    return submitted + notSubmitted;
  }, [submitted, notSubmitted]);

  return (
    <Card className="flex flex-col">
      <CardHeader className="p-4 pb-0 sm:p-5 sm:pb-0">
        <CardTitle className="text-base">Assignment status</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 p-4 sm:p-5">
        <ChartContainer
          config={chartConfig}
          className="mx-auto aspect-square max-h-[250px]"
        >
          <PieChart>
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Pie
              data={chartData}
              dataKey="assignments"
              nameKey="status"
              innerRadius={60}
              outerRadius={80}
              stroke="var(--card)"
              strokeWidth={2}
              paddingAngle={5}
            >
              <Label
                content={({ viewBox }) => {
                  if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                    return (
                      <text
                        x={viewBox.cx}
                        y={viewBox.cy}
                        textAnchor="middle"
                        dominantBaseline="middle"
                      >
                        <tspan
                          x={viewBox.cx}
                          y={viewBox.cy}
                          className="fill-foreground text-2xl font-semibold tabular-nums"
                        >
                          {totalAssignments}
                        </tspan>
                        <tspan
                          x={viewBox.cx}
                          y={(viewBox.cy ?? 0) + 24}
                          className="fill-muted-foreground text-sm"
                        >
                          Total
                        </tspan>
                      </text>
                    );
                  }
                  return null;
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
