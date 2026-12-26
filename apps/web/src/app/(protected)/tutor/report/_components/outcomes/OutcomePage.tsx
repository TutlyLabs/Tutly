"use client";

import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { api } from "@/trpc/react";

import { reportHref } from "../hrefs";
import { ReportSkeleton } from "../ReportSkeleton";
import { EditOutcomes } from "./EditOutcomes";
import { OneOutcome } from "./OneOutcome";
import { WithoutOutcome } from "./WithoutOutcome";

const TITLES: Record<string, string> = {
  edit: "Edit the outcomes",
  open: "Without an outcome",
};

/** Everything behind the tab: one outcome, or a list to work on. */
export function OutcomePage({
  courseId,
  show,
}: {
  courseId: string;
  show: string;
}) {
  useHeading(TITLES[show] ?? "Outcomes", reportHref(courseId, "outcomes"));
  const { data, error, refetch } = api.outcomes.get.useQuery({ courseId });
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  if (show === "edit")
    return <EditOutcomes courseId={courseId} course={data} />;
  if (show === "open") {
    return <WithoutOutcome courseId={courseId} course={data} />;
  }
  return <OneOutcome course={data} number={Number(show)} />;
}
