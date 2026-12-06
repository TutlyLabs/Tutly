"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/trpc/react";
import { useRouter } from "next/navigation";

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
import { Button, buttonVariants } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { RadioGroup, RadioGroupItem } from "@tutly/ui/radio-group";

interface CourseFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "add" | "edit";
  defaultValues?: {
    id?: string;
    title: string;
    isPublished: boolean;
    image?: string;
  };
}

export default function CourseFormModal({
  open,
  onOpenChange,
  mode,
  defaultValues,
}: CourseFormModalProps) {
  const [courseTitle, setCourseTitle] = useState(defaultValues?.title ?? "");
  const [isPublished, setIsPublished] = useState(
    defaultValues?.isPublished ?? false,
  );
  const [img, setImg] = useState(defaultValues?.image ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeleteAlert, setShowDeleteAlert] = useState(false);
  const router = useRouter();

  const createCourse = api.courses.createCourse.useMutation();
  const updateCourse = api.courses.updateCourse.useMutation();
  const deleteCourse = api.courses.deleteCourse.useMutation();

  const handleSubmit = async () => {
    try {
      setIsSubmitting(true);
      if (mode === "add") {
        await createCourse.mutateAsync({
          title: courseTitle,
          isPublished,
          image: img,
        });
        toast.success("New course added successfully");
      } else {
        if (!defaultValues?.id) throw new Error("Course ID is required");
        await updateCourse.mutateAsync({
          id: defaultValues.id,
          title: courseTitle,
          isPublished,
          image: img,
        });
        toast.success("Course updated successfully");
      }

      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(`Failed to ${mode === "add" ? "add" : "edit"} course`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      if (!defaultValues?.id) throw new Error("Course ID is required");
      await deleteCourse.mutateAsync({
        id: defaultValues.id,
      });

      toast.success("Course deleted successfully");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error("Failed to delete course");
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {mode === "add" ? "New course" : "Edit course"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Enter course title"
              />
            </div>

            <div className="space-y-2">
              <Label>Published</Label>
              <RadioGroup
                value={String(isPublished)}
                onValueChange={(value: string) =>
                  setIsPublished(value === "true")
                }
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="true" id="yes" />
                  <Label htmlFor="yes" className="font-normal">
                    Yes, visible to students
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="false" id="no" />
                  <Label htmlFor="no" className="font-normal">
                    No, keep as draft
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label htmlFor="image">Image URL</Label>
              <Input
                id="image"
                value={img}
                onChange={(e) => setImg(e.target.value)}
                placeholder="Paste image link here"
              />
              <p className="text-muted-foreground text-xs">
                Shown as the 16:9 cover on the course card.
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            {mode === "edit" && (
              <Button
                variant="destructive"
                className="sm:mr-auto"
                onClick={() => setShowDeleteAlert(true)}
              >
                Delete
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              disabled={isSubmitting || !courseTitle}
              onClick={handleSubmit}
            >
              {isSubmitting ? "Saving..." : mode === "add" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteAlert} onOpenChange={setShowDeleteAlert}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this course?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              course and all its associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className={buttonVariants({ variant: "destructive" })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
