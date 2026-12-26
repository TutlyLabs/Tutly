"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EllipsisVertical, Pencil, Trash2 } from "lucide-react";

import { FileLink } from "@/components/chat/Bubble";
import { MessageText } from "@/components/chat/MessageText";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Parts } from "@tutly/ui/parts";
import { toast } from "@tutly/ui/toast";

import type { Notice } from "./words";
import { NotYet } from "./NotYet";
import { sentAt } from "./words";

export function NoticeCard({ notice }: { notice: Notice }) {
  const { title, text, file, writer, createdAt, isChanged, readBy } = notice;
  const [showsMissing, setShowsMissing] = useState(false);
  return (
    <li className="bg-background dark:bg-raised relative rounded-[1.125rem] px-5 pt-4.25 pb-3.75">
      <h2 className="pr-8 text-[1.03125rem] font-semibold tracking-[-0.015em] text-pretty">
        {title}
      </h2>
      <div className="mt-0.5 max-w-150 space-y-2 leading-normal">
        <MessageText content={text} />
      </div>
      {file && (
        <div className="bg-panel dark:bg-track mt-2.5 max-w-95 rounded-xl px-3.5 py-2">
          <FileLink href={file.url} name={file.name} />
        </div>
      )}
      <footer className="text-muted-foreground mt-2.25 flex justify-between gap-3 text-[0.84375rem]">
        <Parts className="min-w-0">
          <span>{writer ?? "Office"}</span>
          <time dateTime={createdAt.toISOString()}>{sentAt(createdAt)}</time>
          {isChanged && <span>Changed</span>}
        </Parts>
        {readBy !== null && (
          <button
            type="button"
            onClick={() => setShowsMissing(true)}
            className="hover:text-foreground relative shrink-0 cursor-pointer transition-colors duration-150 after:absolute after:-inset-2.5"
          >
            Read by {readBy.toLocaleString("en-IN")}
          </button>
        )}
      </footer>
      {notice.canChange && <Change notice={notice} />}
      <NotYet
        notice={showsMissing ? notice : null}
        onClose={() => setShowsMissing(false)}
      />
    </li>
  );
}

function Change({ notice: { id, title } }: { notice: Notice }) {
  const router = useRouter();
  const utils = api.useUtils();
  const [isAsking, setAsking] = useState(false);
  const remove = api.collegeNotices.delete.useMutation({
    onSuccess: async () => {
      toast.done("Notice deleted");
      void utils.chat.list.invalidate();
      await utils.collegeNotices.list.invalidate();
    },
    onError: (error) => toast.failed("delete the notice", error),
  });
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Change “${title}”`}
          className="text-muted-foreground hover:text-foreground hover:bg-track absolute top-2.5 right-2.5 grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-150"
        >
          <EllipsisVertical className="size-4.5" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => router.push(`/community/notice?id=${id}`)}
          >
            <Pencil aria-hidden />
            Change
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setAsking(true)}
          >
            <Trash2 aria-hidden />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={isAsking} onOpenChange={setAsking}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this notice?</DialogTitle>
            <DialogDescription>
              “{title}” is then gone for everybody, also from their
              notifications.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate({ id }, { onSuccess: () => setAsking(false) })
              }
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
