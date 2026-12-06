"use client";

import { isTRPCClientError } from "@trpc/client";
import { useSandpack } from "@codesandbox/sandpack-react";
import { useState } from "react";
import Confetti from "react-confetti";
import { toast } from "sonner";
import { IoWarningOutline } from "react-icons/io5";
import { useRouter } from "next/navigation";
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
  mentorDetails,
  isLoading,
}: {
  user: any;
  assignmentDetails: any;
  mentorDetails: any;
  isLoading?: boolean;
}) => {
  const [confetti, setConfetti] = useState(false);
  const [isSubmitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState("Submit");
  const { sandpack } = useSandpack();
  const { files } = sandpack || {};
  const router = useRouter();
  const createSubmission = api.submissions.createSubmission.useMutation();

  const handleSubmit = async () => {
    if (!user?.username || !user.email || !assignmentDetails?.title) {
      toast.error("Error submitting assignment");
      return;
    }

    try {
      const maxSubmissions = assignmentDetails.maxSubmissions;
      if (maxSubmissions <= assignmentDetails.submissions.length) {
        toast.error("Assignment has reached maximum number of submissions");
        return;
      }
      setSubmitting(true);
      toast.loading("Submitting assignment");

      const result = await createSubmission.mutateAsync({
        assignmentDetails,
        mentorDetails,
        files,
      });

      toast.dismiss();

      setConfetti(true);
      setTimeout(() => setConfetti(false), 5000);
      toast.success("Assignment submitted successfully");
      setStatus("Submitted");
      router.push("/assignments");
    } catch (e) {
      toast.dismiss();
      // tRPC failures already toast via the global mutation handler.
      if (!isTRPCClientError(e)) toast.error("Error submitting assignment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size="sm"
          className="max-sm:h-10 max-sm:px-4"
          disabled={isSubmitting || status === "Submitted"}
        >
          {status}
        </Button>
      </AlertDialogTrigger>
      <div>
        {confetti && (
          <Confetti
            width={1600}
            height={window.innerHeight || 1000}
            numberOfPieces={400}
            friction={0.99}
            colors={[
              "#ff0000",
              "#00ff00",
              "#0000ff",
              "#ffff00",
              "#ff00ff",
              "#00ffff",
            ]}
          />
        )}
      </div>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Submit this assignment?</AlertDialogTitle>
          <AlertDialogDescription>
            You are submitting your code for{" "}
            <Link
              href={`${assignmentDetails.link}`}
              target="_blank"
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              {assignmentDetails.title}
            </Link>
            .
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="bg-warning/12 text-warning flex items-start gap-2 rounded-lg px-3 py-2 text-sm">
          <IoWarningOutline className="mt-0.5 size-4 shrink-0" />
          Once submitted, you cannot edit your code.
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isLoading || isSubmitting || status === "Submitted"}
            onClick={handleSubmit}
          >
            Submit
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default Submit;
