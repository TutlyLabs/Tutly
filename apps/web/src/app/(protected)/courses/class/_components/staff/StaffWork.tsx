"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  EllipsisVertical,
  FileText,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { editWorkHref, newWorkHref } from "@/components/teach/work-links";
import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { dueDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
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
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { OutOf } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Progress } from "@tutly/ui/progress";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { markingHref } from "../../../../assignments/_components/marking/HandInRow";
import { NewWorkDialog } from "../../../../dashboard/_components/home/NewWorkDialog";
import type { CoursePage } from "../../../_components/staff/StaffCourse";
import type { StaffClass as ClassItem } from "../../../_components/staff/StaffWeeks";
import type { Attachment, ClassDetails } from "../class-details";
import { ClassFile } from "../ClassFile";

const LinkAssignmentDialog = dynamic(() => import("../LinkAssignmentDialog"));

export type Results = RouterOutputs["staffCourses"]["classResults"];

/** Assignments and files of a class, with how many handed in. */
export function StaffWork({
  course,
  item,
  details,
  results,
}: {
  course: CoursePage;
  item: ClassItem;
  details: ClassDetails;
  results: Results | undefined;
}) {
  const { canManage } = course;
  const [dialog, setDialog] = useState<"file" | "link" | Attachment>();
  const [toDelete, setToDelete] = useState<Attachment>();
  const isAssignment = ({ attachmentType }: Attachment) =>
    attachmentType === "ASSIGNMENT";
  const work = details.attachments.filter(isAssignment);
  const files = details.attachments.filter((file) => !isAssignment(file));
  const resultOf = (id: string) => results?.work.find((one) => one.id === id);
  const menu = (one: Attachment) =>
    canManage && (
      <More
        name={one.title}
        editHref={isAssignment(one) ? editWorkHref(one.id) : undefined}
        onEdit={() => setDialog(one)}
        onDelete={() => setToDelete(one)}
      />
    );
  const inCourse = (one: ClassItem) => ({ ...one, courseId: course.id });

  return (
    <>
      {details.attachments.length === 0 && (
        <p className="text-muted-foreground m-auto max-w-58 py-8 text-center">
          <b className="text-foreground text-item block">Nothing here yet</b>
          {canManage
            ? "Assignments and files of this class."
            : "This class has no assignment and no files."}
        </p>
      )}
      <ul className="divide-line divide-y">
        {work.map((one) => (
          <li key={one.id} className="flex gap-2 py-3.5 first:pt-0">
            <div className="min-w-0 flex-1">
              <Assignment
                item={one}
                result={resultOf(one.id)}
                students={results?.students ?? 0}
              />
            </div>
            {menu(one)}
          </li>
        ))}
      </ul>
      {files.length > 0 && (
        <div className={cn(work.length > 0 && "pt-4")}>
          <p className="text-muted-foreground text-[0.8125rem]">Files</p>
          <ul className="divide-line divide-y">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ClassFile file={file} />
                </div>
                {menu(file)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {canManage && (
        <div className="mt-auto flex gap-2 pt-3.5 *:min-w-0 *:flex-1 *:px-2.5">
          <Button
            variant="secondary"
            className="bg-track"
            onClick={() => setDialog("link")}
          >
            Choose one
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button>
                <Plus />
                New
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={newWorkHref(course.id, item.id)}>
                  <ListChecks />
                  Assignment
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("file")}>
                <FileText />
                File
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <NewWorkDialog
        item={dialog && dialog !== "link" ? inCourse(item) : undefined}
        existing={typeof dialog === "object" ? dialog : undefined}
        classes={course.classList.map(inCourse)}
        onClose={() => setDialog(undefined)}
      />
      {dialog === "link" && (
        <LinkAssignmentDialog
          open
          onOpenChange={(isOpen) => !isOpen && setDialog(undefined)}
          courseId={course.id}
          classId={item.id}
        />
      )}
      <DeleteWork
        item={toDelete}
        handedIn={toDelete ? (resultOf(toDelete.id)?.handedIn ?? 0) : 0}
        onClose={() => setToDelete(undefined)}
      />
    </>
  );
}

function Assignment({
  item: { id, title, dueDate },
  result,
  students,
}: {
  item: Attachment;
  result: Results["work"][number] | undefined;
  students: number;
}) {
  return (
    <>
      <Link
        href={`/assignments/detail?id=${id}`}
        className="text-[1.0625rem] leading-tight font-[650] tracking-[-0.02em] underline-offset-4 hover:underline"
      >
        {title}
      </Link>
      {result && (
        <Progress
          value={result.handedIn}
          max={students}
          label="Handed in"
          className="mt-2.5 mb-1.5"
        />
      )}
      <Parts className="text-muted-foreground">
        {result && (
          <span>
            <b className="text-foreground font-semibold">
              <OutOf value={result.handedIn} of={students} />
            </b>{" "}
            handed in
          </span>
        )}
        {result && result.toMark > 0 && (
          <Link href={markingHref(id)} className="underline underline-offset-4">
            {result.toMark} to mark
          </Link>
        )}
        {dueDate && dueDay(dueDate)}
      </Parts>
    </>
  );
}

function More({
  name,
  editHref,
  onEdit,
  onDelete,
}: {
  name: string;
  /** Assignments have a page of their own. */
  editHref?: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`More about ${name}`}
        className="text-muted-foreground hover:bg-track hover:text-foreground relative -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1.5"
      >
        <EllipsisVertical className="size-4.5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {editHref ? (
          <DropdownMenuItem asChild>
            <Link href={editHref}>
              <Pencil />
              Edit
            </Link>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil />
            Edit
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DeleteWork({
  item,
  handedIn,
  onClose,
}: {
  item: Attachment | undefined;
  handedIn: number;
  onClose: () => void;
}) {
  const hasWork = handedIn > 0;
  const refresh = useRefresh();
  const remove = api.attachments.deleteAttachment.useMutation({
    onSuccess: () => {
      toast.deleted();
      refresh();
    },
    onError: (error) => toast.failed("delete it", error),
  });
  return (
    <AlertDialog open={!!item} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {hasWork ? `${item?.title} stays` : `Delete ${item?.title}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {hasWork
              ? `${plural(handedIn, "student has", "students have")} handed in, and their work is never deleted. You can edit it instead.`
              : "This cannot be taken back."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{hasWork ? "Close" : "Keep it"}</AlertDialogCancel>
          {!hasWork && (
            <AlertDialogAction
              onClick={() => item && remove.mutate({ id: item.id })}
            >
              Delete
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
