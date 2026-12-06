import { Bar, BarChart, XAxis, YAxis } from "recharts";

import type { ChartConfig } from "@tutly/ui/chart";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@tutly/ui/chart";

import { ChartCard, ChartEmpty } from "./chart-card";

const BROWSERS = ["evaluated", "unreviewed", "unsubmitted"] as const;
const buildChartData = (data: number[]) =>
  BROWSERS.map((browser, idx) => ({
    browser,
    submissions: data[idx] ?? 0,
    fill: `var(--color-${browser})`,
  }));

const chartConfig = {
  submissions: {
    label: "Submissions",
  },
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
  edge: {
    label: "Edge",
    color: "var(--chart-4)",
  },
  other: {
    label: "Other",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

export function StudentBarchart({ data }: any) {
  if (!data || data.every((val: number) => val === 0)) {
    return (
      <ChartCard title="Assignments">
        <ChartEmpty message="No assignment data yet" />
      </ChartCard>
    );
  }

  const chartData = buildChartData(data as number[]);
  return (
    <ChartCard title="Assignments">
      <ChartContainer config={chartConfig} className="h-full w-full">
        <BarChart
          accessibilityLayer
          data={chartData}
          layout="vertical"
          margin={{
            left: 20,
          }}
        >
          <YAxis
            dataKey="browser"
            type="category"
            tickLine={false}
            tickMargin={5}
            axisLine={false}
            tickFormatter={(value) =>
              chartConfig[value as keyof typeof chartConfig]?.label
            }
          />
          <XAxis dataKey="submissions" type="number" hide />
          <ChartTooltip
            cursor={false}
            content={<ChartTooltipContent hideLabel />}
          />
          <Bar dataKey="submissions" radius={5} />
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
}
