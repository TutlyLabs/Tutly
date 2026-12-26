export type ReportTab = "overview" | "students";

interface Part {
  /** Username of a mentor: only the own group. */
  mentor?: string;
  section?: string;
}

export const reportHref = (
  courseId: string,
  tab: ReportTab = "overview",
  { mentor, section }: Part = {},
) => {
  const params = new URLSearchParams({ id: courseId });
  if (section) params.set("section", section);
  if (tab === "students") params.set("tab", tab);
  if (mentor) params.set("mentor", mentor);
  return `/tutor/report?${params.toString()}`;
};

export const departmentHref = (department: string, tab: ReportTab) =>
  `/tutor/report?${new URLSearchParams({ department, tab }).toString()}`;

export const studentHref = (courseId: string, username: string) =>
  `/tutor/report/student?${new URLSearchParams({ id: courseId, username }).toString()}`;
