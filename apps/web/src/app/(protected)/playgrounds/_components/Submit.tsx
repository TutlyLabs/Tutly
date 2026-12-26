"use client";

import { useSandpack } from "@codesandbox/sandpack-react";
import { useState } from "react";
import { Check } from "lucide-react";
import { useCelebration } from "@tutly/ui/celebrate";
import { toast } from "@tutly/ui/toast";
import { IoWarningOutline } from "react-icons/io5";
import { useRouter } from "next/navigation";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import Link from "next/link";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";

const Submit = ({
  user,
  assignmentDetails,
  isLoading,
}: {
  user: any;
  assignmentDetails: any;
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
  const isNew = useLook() === "new";

  const handleSubmit = async () => {
    if (!user?.username || !assignmentDetails?.title) {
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

  if (isNew) {
    const left =
      assignmentDetails.maxSubmissions - assignmentDetails.submissions.length;
    return (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button ref={button} disabled={isSubmitting || isDone || left < 1}>
            {isDone && <Check />}
            {isDone
              ? "Handed in"
              : isSubmitting
                ? "Handing in"
                : left < 1
                  ? "No tries left"
                  : "Hand in"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hand in this code?</AlertDialogTitle>
            <AlertDialogDescription>
              Your mentor gets it as it is now.{" "}
              {left === 1
                ? assignmentDetails.maxSubmissions === 1
                  ? "You can hand it in only once."
                  : "This is your last try."
                : `You can hand it in ${left - 1} more ${left === 2 ? "time" : "times"} after this.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep working</AlertDialogCancel>
            <AlertDialogAction
              disabled={isLoading || isSubmitting}
              onClick={handleSubmit}
            >
              Hand in
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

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
