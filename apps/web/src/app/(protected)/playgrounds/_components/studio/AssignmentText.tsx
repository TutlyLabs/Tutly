"use client";

import ContentPreview from "@/components/ContentPreview";
import { dueWords } from "@/lib/when";
import { Parts } from "@tutly/ui/parts";

export interface AssignmentTextProps {
  assignment: {
    details?: string | null;
    detailsJson?: unknown;
    dueDate?: Date | null;
    maxSubmissions?: number;
  };
}

/** What to do, beside or in front of the code. */
export default function AssignmentText({
  assignment: { details, detailsJson, dueDate, maxSubmissions },
}: AssignmentTextProps) {
  const due = dueDate && dueWords(dueDate);
  const day = due && (due.day.startsWith("Was") ? due.day : `Due ${due.day}`);
  const isWritten = Boolean(details) || Boolean(detailsJson);
  return (
    <>
      <Parts className="text-muted-foreground text-small mb-4">
        {due && `${day}, ${due.detail}`}
        {maxSubmissions === 1 && "You can hand it in once."}
        {maxSubmissions !== undefined &&
          maxSubmissions > 1 &&
          `Up to ${maxSubmissions} tries`}
      </Parts>
      {isWritten ? (
        <div data-slot="brief">
          <ContentPreview content={details ?? ""} jsonContent={detailsJson} />
        </div>
      ) : (
        <p>There is no written text. Your mentor can tell you what to do.</p>
      )}
    </>
  );
}
