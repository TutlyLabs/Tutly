"use client";

import { useId, useState } from "react";

import type { Message } from "@/components/chat/chats";
import { firstName } from "@/lib/first-name";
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
import { Label } from "@tutly/ui/label";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

import { Said } from "./Said";
import { judgeWords } from "./words";

const MAX_REASON = 500;

export function ReportDialog({
  message,
  onClose,
}: {
  message: Message | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={message !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {message && <Ask message={message} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Ask({ message, onClose }: { message: Message; onClose: () => void }) {
  const field = useId();
  const [reason, setReason] = useState("");
  const { id: messageId, sender } = message;
  const { data: judges } = api.messageReports.judges.useQuery({ messageId });
  const report = api.messageReports.report.useMutation({
    onSuccess: ({ isNew }) => {
      toast.done(
        isNew ? "Reported to the college" : "You have reported it already",
      );
      onClose();
    },
    onError: (error) => toast.failed("report the message", error),
  });
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (!report.isPending) report.mutate({ messageId, reason });
      }}
    >
      <DialogHeader>
        <DialogTitle>Report to the college?</DialogTitle>
        <DialogDescription className="sr-only">
          Somebody at the college looks at this message.
        </DialogDescription>
      </DialogHeader>
      <ul className="bg-panel dark:bg-track max-h-48 overflow-y-auto rounded-2xl p-1">
        <Said message={message} isMeant />
      </ul>
      <div>
        <Label htmlFor={field}>What is wrong with it?</Label>
        <Textarea
          id={field}
          value={reason}
          maxLength={MAX_REASON}
          onChange={(event) => setReason(event.target.value)}
          className="mt-2 min-h-21"
        />
        <p className="text-muted-foreground mt-2.5 min-h-10 text-sm">
          {judges &&
            `${judgeWords(judges)} ${firstName(sender.name)} does not learn who reported it.`}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={report.isPending}>
          Report
        </Button>
      </DialogFooter>
    </form>
  );
}
