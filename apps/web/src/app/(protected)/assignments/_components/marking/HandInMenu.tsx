"use client";

import { useState } from "react";
import { EllipsisVertical, RefreshCw, Trash2 } from "lucide-react";

import { useCan } from "@/lib/permissions/client";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { toast } from "@tutly/ui/toast";

import type { QueueItem } from "./Stage";

/** What is rarely needed for one hand-in: run its tests again, or delete it. */
export function HandInMenu({
  item: { id, person, tests },
  onDeleted,
}: {
  item: QueueItem;
  onDeleted: () => void;
}) {
  const canDelete = useCan("submission", "delete");
  const canRun = useCan("testRun", "rerun") && tests !== null;
  const [isAsking, setAsking] = useState(false);
  const runAgain = api.testRuns.enqueueOfficial.useMutation({
    onSuccess: () => toast.done("The tests run again"),
    onError: (error) => toast.failed("start the tests", error),
  });
  const remove = api.submissions.deleteSubmission.useMutation({
    onSuccess: () => {
      toast.deleted(`the work of ${person.name}`);
      onDeleted();
    },
    onError: (error) => toast.failed("delete it", error),
  });
  if (!canRun && !canDelete) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`More for the work of ${person.name}`}
          className="text-muted-foreground hover:text-foreground relative ml-auto grid size-9 shrink-0 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1 max-md:-mt-2 max-md:mr-9 max-md:self-start"
        >
          <EllipsisVertical className="size-4.75" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canRun && (
            <DropdownMenuItem
              disabled={runAgain.isPending}
              onSelect={() => runAgain.mutate({ submissionId: id })}
            >
              <RefreshCw />
              Run the tests again
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem onSelect={() => setAsking(true)}>
              <Trash2 />
              Delete this work
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={isAsking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete the work of {person.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Its marks and test results go with it, and it cannot be undone.
              The student can hand in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate({ submissionId: id })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
