export type ReportTab = "overview" | "students" | "outcomes";

export const reportHref = (
  courseId: string,
  tab: ReportTab = "overview",
  mentorUsername?: string,
) => {
  const params = new URLSearchParams({ id: courseId });
  if (tab !== "overview") params.set("tab", tab);
  if (mentorUsername) params.set("mentor", mentorUsername);
  return `/tutor/report?${params.toString()}`;
};

export const studentHref = (courseId: string, username: string) =>
  `/tutor/report/student?${new URLSearchParams({ id: courseId, username }).toString()}`;

/** One outcome by its number, the questions without one, or the list to edit. */
export const outcomesHref = (
  courseId: string,
  show: number | "open" | "edit",
) =>
  `/tutor/report/outcomes?${new URLSearchParams({ id: courseId, show: String(show) }).toString()}`;
