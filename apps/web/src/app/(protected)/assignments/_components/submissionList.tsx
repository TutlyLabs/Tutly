"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { UserLink } from "@/components/UserLink";

import { cn } from "@tutly/utils";

import SortBy from "./SortBy";

export const SubmissionList = ({
  assignmentId,
  assignment,
  submissions,
  searchParams,
  username,
}: {
  assignmentId: any;
  assignment: any;
  submissions: any;
  searchParams: any;
  username: any;
}) => {
  const router = useRouter();
  const sortBy = searchParams?.sortBy || "username";

  useEffect(() => {
    if (searchParams?.submissionId) {
      const element = document.getElementById(
        `submission-${searchParams.submissionId}`,
      );
      if (element) {
        element.scrollIntoView({ block: "center" });
      }
    }
  }, [searchParams?.submissionId]);

  submissions = submissions.sort((a: any, b: any) => {
    if (sortBy == "username") {
      return a.enrolledUser.username.localeCompare(b.enrolledUser.username);
    } else if (sortBy == "points") {
      return b.points.length - a.points.length;
    } else if (sortBy == "submissionCount") {
      return a.submissionCount - b.submissionCount;
    } else if (sortBy == "submissionIndex") {
      return a.submissionIndex - b.submissionIndex;
    } else if (sortBy == "submissionDate") {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
  });

  return (
    <div className="h-full overflow-y-auto">
      <SortBy />
      <div className="border-b p-2">
        <p className="text-sm font-semibold">
          Submissions {assignment && `(max: ${assignment?.maxSubmissions})`}
        </p>
        <p className="text-muted-foreground text-xs tabular-nums">
          {
            submissions.filter(
              (submission: any) => submission?.points.length === 0,
            ).length
          }{" "}
          un-evaluated / {submissions.length} total
        </p>
      </div>
      <div>
        {Array.isArray(submissions) &&
          submissions.map((singleSubmission: any, index) => {
            if (!singleSubmission) return null;
            let hrefLink = username
              ? `/assignments/evaluate?id=${assignmentId}&username=${singleSubmission.enrolledUser.username}&submissionId=${singleSubmission.id}`
              : `/assignments/evaluate?id=${assignmentId}&submissionId=${singleSubmission.id}`;

            const sortBy = searchParams?.sortBy;
            const isReviewed =
              singleSubmission.review?.status === "REVIEWED" ||
              singleSubmission.review?.status === "AUTO_SCORED";

            if (sortBy) {
              if (username) {
                hrefLink = `/assignments/evaluate?id=${assignmentId}&username=${singleSubmission.enrolledUser.username}&submissionId=${singleSubmission.id}&sortBy=${sortBy}`;
              } else {
                hrefLink = `/assignments/evaluate?id=${assignmentId}&submissionId=${singleSubmission.id}&sortBy=${sortBy}`;
              }
            }

            if (singleSubmission.id === searchParams?.submissionId) {
              hrefLink = `${hrefLink}#submission-${singleSubmission.id}`;
            }

            return (
              <div
                key={index}
                id={
                  singleSubmission.id === searchParams?.submissionId
                    ? `submission-${singleSubmission.id}`
                    : undefined
                }
                onClick={() => router.push(hrefLink)}
                className={cn(
                  "hover:bg-muted/60 cursor-pointer border-b p-2 transition-colors",
                  singleSubmission.id == searchParams?.submissionId &&
                    "bg-accent text-primary",
                  isReviewed && "text-success",
                )}
              >
                <p className="flex items-center gap-1 text-sm">
                  <UserLink
                    username={singleSubmission.enrolledUser.username}
                    target="_blank"
                    stopPropagation
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {singleSubmission.enrolledUser.username}
                  </UserLink>
                  {singleSubmission.submissionCount > 1 &&
                    ` (${singleSubmission.submissionIndex}/${singleSubmission.submissionCount})`}
                </p>
                <p className="text-muted-foreground text-xs">
                  {singleSubmission.enrolledUser.user.name}
                </p>
                {!assignment && (
                  <p className="text-muted-foreground text-xs">
                    {singleSubmission?.assignment?.title}
                  </p>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
};
