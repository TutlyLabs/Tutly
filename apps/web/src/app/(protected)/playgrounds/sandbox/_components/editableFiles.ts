const listOf = (value: unknown): string[] | null =>
  Array.isArray(value) && value.length > 0 ? (value as string[]) : null;

/** The only files a student may change, or `null` when it is all of them. */
export const editableFilesOf = (
  assignment: { detailsJson: unknown } | null | undefined,
  fromTemplate: unknown,
): string[] | null => {
  if (!assignment) return null;
  const details = assignment.detailsJson as { editableFiles?: unknown } | null;
  return listOf(fromTemplate) ?? listOf(details?.editableFiles);
};
