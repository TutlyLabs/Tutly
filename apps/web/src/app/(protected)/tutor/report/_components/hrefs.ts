export type ReportTab = "overview" | "students";

export const reportHref = (
  courseId: string,
  tab: ReportTab = "overview",
  mentorUsername?: string,
) => {
  const params = new URLSearchParams({ id: courseId });
  if (tab === "students") params.set("tab", tab);
  if (mentorUsername) params.set("mentor", mentorUsername);
  return `/tutor/report?${params.toString()}`;
};

export const studentHref = (courseId: string, username: string) =>
  `/tutor/report/student?${new URLSearchParams({ id: courseId, username }).toString()}`;
