"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { useSearchParams, useRouter } from "next/navigation";
import type { RouterInputs } from "@/trpc/react";

type ReviewSort = NonNullable<
  RouterInputs["assignments"]["listSubmissionsToReview"]["sort"]
>;

const SORT_OPTIONS: Array<{ value: ReviewSort; label: string }> = [
  { value: "username", label: "Username" },
  { value: "submissionDate", label: "Submission Date" },
  { value: "points", label: "Points" },
  { value: "submissionIndex", label: "Submission Index" },
  { value: "submissionCount", label: "Submission Count" },
];

export const toReviewSort = (value: string | null): ReviewSort =>
  SORT_OPTIONS.find((option) => option.value === value)?.value ?? "username";

const SortBy = () => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const params = new URLSearchParams(searchParams.toString());

  const handleValueChange = (value: string) => {
    params.set("sortBy", value);
    router.push(`?${params.toString()}`);
  };

  return (
    <div className="flex items-center border-b p-1 sm:p-2">
      <p className="text-sm font-semibold text-nowrap max-sm:hidden">Sort by</p>
      <div className="sm:ml-2">
        <Select
          value={toReviewSort(searchParams.get("sortBy"))}
          onValueChange={handleValueChange}
        >
          <SelectTrigger className="w-[130px]">
            <SelectValue placeholder="Select sorting option" />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {SORT_OPTIONS.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
};

export default SortBy;
