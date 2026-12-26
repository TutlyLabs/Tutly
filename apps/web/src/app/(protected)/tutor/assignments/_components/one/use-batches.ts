import { groupCourses } from "@/lib/batches";
import { api } from "@/trpc/react";

import { batchRows } from "../list/batch-rows";

/** The same assignment in every batch of the course, this one included. */
export function useBatches(workId: string | undefined, courseId: string) {
  const { data } = api.staffWork.overview.useQuery(undefined, {
    enabled: workId !== undefined,
  });
  if (!data || !workId) return [];
  const running = data.courses.filter(({ isOver }) => !isOver);
  const courses =
    groupCourses(running).find((group) =>
      group.courses.some(({ id }) => id === courseId),
    )?.courses ?? [];
  if (courses.length < 2) return [];
  const row = batchRows(
    data.work,
    courses.map(({ id }) => id),
  ).find(({ inBatch }) => inBatch.some((work) => work?.id === workId));
  return courses.flatMap(({ label }, index) => {
    const work = row?.inBatch[index];
    return work ? [{ id: work.id, label }] : [];
  });
}
