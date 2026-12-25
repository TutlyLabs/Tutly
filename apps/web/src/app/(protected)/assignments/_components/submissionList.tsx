"use client";

import { useEffect, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";

import { ListSkeleton } from "@/components/loader/Skeletons";
import { UserLink } from "@/components/UserLink";
import { api } from "@/trpc/react";
import { cn } from "@tutly/utils";
import { Button } from "@tutly/ui/button";

import SortBy, { toReviewSort } from "./SortBy";

const PAGE_SIZE = 50;

export const SubmissionList = ({
  assignmentId,
  maxSubmissions,
  submissionId,
  username,
}: {
  assignmentId: string;
  maxSubmissions?: number | null;
  submissionId?: string;
  username?: string;
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sort = toReviewSort(searchParams.get("sortBy"));
  const listKey = [assignmentId, username, sort].join();
  // The list opens on the page with the submission the address names.
  const [opened, setOpened] = useState({ listKey, submissionId });
  const [chosen, setChosen] = useState<{ listKey: string; page: number }>();
  if (opened.listKey !== listKey) setOpened({ listKey, submissionId });

  const { data, isLoading } = api.assignments.listSubmissionsToReview.useQuery(
    {
      assignmentId,
      username,
      sort,
      limit: PAGE_SIZE,
      ...(chosen?.listKey === listKey
        ? { page: chosen.page }
        : { submissionId: opened.submissionId }),
    },
    { placeholderData: keepPreviousData },
  );
  const page = data?.page ?? 1;
  const isListed = data?.items.some(({ id }) => id === submissionId);

  useEffect(() => {
    if (!isListed) return;
    document
      .getElementById(`submission-${submissionId}`)
      ?.scrollIntoView({ block: "center" });
  }, [submissionId, isListed]);

  const open = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("submissionId", id);
    router.push(`/assignments/evaluate?${params.toString()}`);
  };

  return (
    <div className="h-full overflow-y-auto">
      <SortBy />
      <div className="border-b p-2">
        <p className="text-sm font-semibold">
          Submissions {maxSubmissions != null && `(max:${maxSubmissions})`}
        </p>
        <p className="text-xs text-slate-600">
          {data?.unevaluated ?? 0} un-evaluated / {data?.total ?? 0} total
        </p>
      </div>
      {isLoading && <ListSkeleton rows={6} />}
      {data?.items.map((item) => (
        <div
          key={item.id}
          id={`submission-${item.id}`}
          onClick={() => open(item.id)}
          className={cn(
            "cursor-pointer border-b p-2 hover:bg-gray-100 hover:text-blue-500",
            item.id === submissionId && "bg-gray-100 text-blue-500",
            item.reviewed && "text-green-500",
          )}
        >
          <p className="flex items-center gap-1 text-sm">
            <UserLink
              username={item.username}
              target="_blank"
              stopPropagation
              className="hover:text-blue-600"
            >
              {item.username}
            </UserLink>
            {item.submissionCount > 1 &&
              ` (${item.submissionIndex}/${item.submissionCount})`}
          </p>
          <p className="text-xs text-slate-600">{item.name}</p>
        </div>
      ))}
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between p-2 text-xs">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setChosen({ listKey, page: page - 1 })}
          >
            Previous
          </Button>
          {page}/{data.totalPages}
          <Button
            variant="outline"
            size="sm"
            disabled={page >= data.totalPages}
            onClick={() => setChosen({ listKey, page: page + 1 })}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
};
