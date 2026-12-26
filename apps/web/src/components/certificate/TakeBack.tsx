"use client";

import { useRouter } from "next/navigation";

import { api } from "@/trpc/react";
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
import { toast } from "@tutly/ui/toast";

/** For staff of the college that gave the certificate. */
export function TakeBack({
  number,
  isTakenBack,
}: {
  number: string;
  isTakenBack: boolean;
}) {
  const router = useRouter();
  const change = api.certificates.setTakenBack.useMutation({
    onSuccess: (answer) => {
      toast.done(answer.isTakenBack ? "Taken back" : "Valid again");
      router.refresh();
    },
    onError: (error) => toast.failed("change the certificate", error),
  });
  const act = () => change.mutate({ number, isTakenBack: !isTakenBack });
  if (isTakenBack)
    return (
      <Button variant="secondary" onClick={act} disabled={change.isPending}>
        Make valid again
      </Button>
    );
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="secondary" disabled={change.isPending}>
          Take back
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Take this certificate back?</AlertDialogTitle>
          <AlertDialogDescription>
            Whoever checks the number will read that it is no longer valid. You
            can make it valid again.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={act}>Take back</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
