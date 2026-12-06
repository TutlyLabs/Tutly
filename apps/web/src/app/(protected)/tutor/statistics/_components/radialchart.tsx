import { TrendingDown, TrendingUp } from "lucide-react";
import { Label, PolarRadiusAxis, RadialBar, RadialBarChart } from "recharts";

import type { ChartConfig } from "@tutly/ui/chart";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@tutly/ui/chart";
import { cn } from "@tutly/utils";

import { ChartCard, ChartEmpty } from "./chart-card";

const chartConfig = {
  present: {
    label: "Present",
    color: "var(--chart-1)",
  },
  absent: {
    label: "Absent",
    color: "var(--muted)",
  },
} satisfies ChartConfig;

export function Radialchart({ data, thisWeek }: any) {
  if (!data || data === "0" || Number.isNaN(Number(data))) {
    return (
      <ChartCard title="Attendance">
        <ChartEmpty message="No attendance data yet" />
      </ChartCard>
    );
  }

  const chartData = [{ present: data, absent: (100 - data).toFixed(2) }];
  const weekDelta = Number.isFinite(Number(thisWeek))
    ? Math.round(Number(thisWeek) * 100) / 100
    : 0;
  const TrendIcon = weekDelta < 0 ? TrendingDown : TrendingUp;
  return (
    <ChartCard
      title="Attendance"
      contentClassName="relative flex flex-col items-center"
    >
      <ChartContainer config={chartConfig} className="h-full w-full">
        <RadialBarChart
          data={chartData}
          endAngle={180}
          innerRadius={80}
          outerRadius={150}
        >
          <ChartTooltip
            cursor={false}
            content={<ChartTooltipContent hideLabel />}
          />
          <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
            <Label
              content={({ viewBox }) => {
                if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                  return (
                    <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle">
                      <tspan
                        x={viewBox.cx}
                        y={(viewBox.cy || 0) - 18}
                        className="fill-foreground text-2xl font-semibold"
                      >
                        {chartData[0]?.present ?? 0}%
                      </tspan>
                      <tspan
                        x={viewBox.cx}
                        y={viewBox.cy || 0}
                        className="fill-muted-foreground text-xs"
                      >
                        classes attended
                      </tspan>
                    </text>
                  );
                }
              }}
            />
          </PolarRadiusAxis>
          <RadialBar
            dataKey="present"
            stackId="a"
            cornerRadius={5}
            fill="var(--color-present)"
            className="stroke-transparent stroke-2"
          />
          <RadialBar
            dataKey="absent"
            fill="var(--color-absent)"
            stackId="a"
            cornerRadius={5}
            className="stroke-transparent stroke-2"
          />
        </RadialBarChart>
      </ChartContainer>
      <p className="text-muted-foreground absolute bottom-4 flex items-center gap-1.5 text-sm">
        This week
        <TrendIcon
          className={cn(
            "size-4",
            weekDelta < 0 ? "text-destructive" : "text-success",
          )}
        />
        <span
          className={cn(
            "font-medium tabular-nums",
            weekDelta < 0 ? "text-destructive" : "text-success",
          )}
        >
          {weekDelta}%
        </span>
      </p>
    </ChartCard>
  );
}
