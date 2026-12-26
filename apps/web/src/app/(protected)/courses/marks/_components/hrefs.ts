/** The marks of a course, or the page where one column is typed. */
export const marksHref = (courseId: string, columnId?: string) => {
  const params = new URLSearchParams({ id: courseId });
  if (columnId) params.set("column", columnId);
  return `/courses/marks?${params.toString()}`;
};
