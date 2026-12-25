import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";

export function NewCourseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const create = api.courses.createCourse.useMutation({
    onSuccess: ({ id }) => {
      void utils.staffCourses.invalidate();
      void utils.courses.invalidate();
      router.push(`/courses/detail?id=${id}`);
    },
    onError: () => toast.error("Could not add the course. Try again."),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New course</DialogTitle>
          <DialogDescription>
            Students see it once you open it for them.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const title = String(
              new FormData(event.currentTarget).get("title"),
            ).trim();
            if (title) create.mutate({ title, isPublished: false });
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="course-title">Name</Label>
            <Input
              id="course-title"
              name="title"
              required
              autoFocus
              autoComplete="off"
              maxLength={120}
              placeholder="Web development (Batch-1)"
            />
          </div>
          <Button type="submit" disabled={create.isPending}>
            Add the course
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
