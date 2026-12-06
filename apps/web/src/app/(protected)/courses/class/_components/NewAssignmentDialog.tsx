"use client";

import { ClipboardList } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { api } from "@/trpc/react";
import NewAttachmentPage from "./NewAssignments";

interface NewAssignmentDialogProps {
  courseId: string;
}

const NewAssignmentDialog = ({ courseId }: NewAssignmentDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: classes } = api.classes.getClassesByCourseId.useQuery({
    courseId,
  });

  // Handle URL parameter for modal
  useEffect(() => {
    const modal = searchParams.get("modal");
    if (modal === "newAssignment") {
      setIsOpen(true);
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.delete("modal");
      const cleanUrl = newSearchParams.toString()
        ? `${window.location.pathname}?${newSearchParams.toString()}`
        : window.location.pathname;
      router.replace(cleanUrl, { scroll: false });
    }
  }, [searchParams, router]);

  const handleComplete = () => {
    setIsOpen(false);
    router.refresh();
  };

  const handleCancel = () => {
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          aria-label="New assignment"
        >
          <ClipboardList />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Create assignment</DialogTitle>
        </DialogHeader>
        <div>
          {classes && classes.length > 0 ? (
            <NewAttachmentPage
              classes={classes}
              courseId={courseId}
              classId={classes[0]?.id ?? ""}
              onComplete={handleComplete}
              onCancel={handleCancel}
            />
          ) : (
            <EmptyState
              icon={<ClipboardList />}
              title="No classes yet"
              description="Create a class first, then add assignments to it."
              className="py-8"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default NewAssignmentDialog;
