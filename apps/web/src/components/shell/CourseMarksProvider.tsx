import { useMemo } from "react";

import { CourseMarks } from "@/components/learn/course-marks";
import { api } from "@/trpc/react";

/** Loaded once, so that a list of courses needs only their titles. */
export function CourseMarksProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data } = api.menu.marks.useQuery(undefined, { staleTime: 300_000 });
  const marks = useMemo(
    () => new Map(data?.map(({ title, image }) => [title, image])),
    [data],
  );
  return <CourseMarks value={marks}>{children}</CourseMarks>;
}
