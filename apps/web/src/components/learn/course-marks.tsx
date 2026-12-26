import { createContext, useContext, useMemo } from "react";

import { api } from "@/trpc/react";

/** Empty outside of the shell, such as on a public profile. */
const CourseMarks = createContext<ReadonlyMap<string, string | null>>(
  new Map(),
);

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

export const useCourseMark = (title: string) =>
  useContext(CourseMarks).get(title);
