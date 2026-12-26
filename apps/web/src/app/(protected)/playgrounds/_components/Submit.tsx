"use client";

import { useSandpack } from "@codesandbox/sandpack-react";
import { useState } from "react";
import { Check } from "lucide-react";
import { useCelebration } from "@tutly/ui/celebrate";
import { toast } from "@tutly/ui/toast";
import { IoWarningOutline } from "react-icons/io5";
import { useRouter } from "next/navigation";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { api } from "@/trpc/react";
import Link from "next/link";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";

const Submit = ({
  user,
  assignmentDetails,
  mentorDetails,
  isLoading,
}: {
  user: any;
  assignmentDetails: any;
  mentorDetails: any;
  isLoading?: boolean;
}) => {
  const [isSubmitting, setSubmitting] = useState(false);
  const [isDone, setDone] = useState(false);
  const button = useCelebration<HTMLButtonElement>("handedIn", isDone);
  const { sandpack } = useSandpack();
  const { files } = sandpack || {};
  const router = useRouter();
  const createSubmission = api.submissions.createSubmission.useMutation();
  const submissionKey = useIdempotencyKey();

  const handleSubmit = async () => {
    if (!user?.username || !user.email || !assignmentDetails?.title) {
      toast.failed("hand it in");
      return;
    }

    try {
      const maxSubmissions = assignmentDetails.maxSubmissions;
      if (maxSubmissions <= assignmentDetails.submissions.length) {
        toast.check("You have used all attempts");
        return;
      }
      setSubmitting(true);

      await createSubmission.mutateAsync({
        assignmentDetails,
        mentorDetails,
        files,
        idempotencyKey: submissionKey.keyFor([assignmentDetails.id, files]),
      });
      submissionKey.done();

      setDone(true);
      setTimeout(() => router.push("/assignments"), 1_000);
    } catch (e) {
      toast.failed("hand it in", e);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          ref={button}
          className="rounded border text-white hover:bg-white hover:text-black"
          disabled={isSubmitting || isDone}
        >
          {isDone && <Check />}
          {isDone ? "Handed in" : isSubmitting ? "Handing in" : "Submit"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm Submission</AlertDialogTitle>
          <p className="mb-2">
            Are you sure you want to submit the
            <Link
              href={`${assignmentDetails.link}`}
              target="_blank"
              className="text-blue-500"
            >
              &nbsp;{assignmentDetails.title}
            </Link>{" "}
            ?
          </p>
          <p className="mb-6 flex items-center gap-1 text-sm text-gray-500">
            <IoWarningOutline className="text-md" /> Once submitted, you cannot
            edit your code.
          </p>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="mr-2 bg-gray-200 text-black hover:bg-gray-300">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isLoading || isSubmitting || isDone}
            className="bg-red-500 text-white hover:bg-red-600"
            onClick={handleSubmit}
          >
            Confirm
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default Submit;
