"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { useRefresh } from "@/hooks/use-refresh";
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
} from "@tutly/ui/alert-dialog";
import { toast } from "@tutly/ui/toast";

export function DeleteAssignment({
  id,
  title,
  backTo,
}: {
  id: string;
  title: string;
  backTo: string;
}) {
  const router = useRouter();
  const refresh = useRefresh();
  const [isAsking, setAsking] = useState(false);
  const remove = api.attachments.deleteAttachment.useMutation({
    onSuccess: () => {
      toast.deleted("assignment");
      router.push(backTo);
      refresh();
    },
    // The server says it when there is work in it.
    onError: (error) => toast.failed("delete the assignment", error),
  });
  return (
    <div>
      <button
        type="button"
        disabled={remove.isPending}
        onClick={() => setAsking(true)}
        className="text-muted-foreground hover:text-danger relative flex cursor-pointer items-center gap-2 text-[0.90625rem] font-medium transition-colors duration-150 after:absolute after:-inset-2.5"
      >
        <Trash2 aria-hidden className="size-4.25" />
        Delete this assignment
      </button>
      <AlertDialog open={isAsking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {title}?</AlertDialogTitle>
            <AlertDialogDescription>
              This only works while nobody has handed anything in. It cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate({ id })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
