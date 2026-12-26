"use client";

import { toast } from "@tutly/ui/toast";
import { api } from "@/trpc/react";
import Submit from "./Submit";
import { Button } from "@tutly/ui/button";
import { Skeleton } from "@tutly/ui/skeleton";

const SubmitAssignment = ({
  currentUser,
  assignmentId,
}: {
  currentUser: any;
  assignmentId: string;
}) => {
  const {
    data: res,
    isPending,
    isError,
    refetch,
  } = api.assignments.getAssignmentDetailsForSubmission.useQuery(
    { id: assignmentId },
    {
      enabled: !!assignmentId,
    },
  );

  if (!assignmentId) return null;

  if (currentUser?.role !== "STUDENT") return null;

  if (isError)
    return (
      <Button variant="secondary" onClick={() => void refetch()}>
        Try again
      </Button>
    );

  return res ? (
    <Submit
      user={currentUser}
      assignmentDetails={res.assignment}
      isLoading={isPending}
    />
  ) : (
    <Skeleton className="look:h-10 look:w-24 look:rounded-full h-8 w-48" />
  );
};

export default SubmitAssignment;
