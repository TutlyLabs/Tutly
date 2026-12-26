"use client";

import { Flag } from "lucide-react";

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

export function ReportButton({ address, id }: { address: string; id: string }) {
  const report = api.portfolio.report.useMutation({
    onSuccess: () => toast.done("Reported. Thank you"),
    onError: (error) => toast.failed("report it", error),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          <Flag />
          <span className="max-md:sr-only">Report</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Report this work?</AlertDialogTitle>
          <AlertDialogDescription>
            For something harmful, or a page that asks for a password. The
            college looks at it. It does not learn who you are.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => report.mutate({ address, id })}>
            Report
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
