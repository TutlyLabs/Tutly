"use client";

import { useState } from "react";

import { plural } from "@/lib/plural";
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
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import type { Room, RoomRow } from "./room";
import { atTime } from "../frame";
import { firstName } from "./room";

export type Act =
  | { what: "tell" }
  | { what: "time" | "end"; row?: RoomRow }
  | { what: "back"; row: RoomRow };

const LENGTHS = [5, 10, 15, 30];
const MINUTE = 60_000;

interface ActProps {
  testId: string;
  room: Room;
  now: () => number;
  onClose: () => void;
  /** It has happened, so the room looks different now. */
  onDone: () => void;
}

function Tell({ testId, room, onClose, onDone }: ActProps) {
  const [text, setText] = useState("");
  const tell = api.papers.tell.useMutation({
    onSuccess: () => {
      toast.done("Everybody sees it");
      onDone();
    },
    onError: (error) => toast.failed("send this", error),
  });
  const { writing } = room.counts;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Write to all</DialogTitle>
          <DialogDescription>
            It stands above the question of everybody who writes, until they
            close it.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          value={text}
          maxLength={500}
          aria-label="Message"
          placeholder="In question 25 the table is called students, not student."
          onChange={(event) => setText(event.currentTarget.value)}
          className="min-h-28"
        />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!text.trim() || tell.isPending}
            onClick={() => tell.mutate({ testId, text: text.trim() })}
          >
            {writing > 0
              ? `Send to ${writing.toLocaleString("en-IN")}`
              : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** More minutes, for one, for all, or for somebody who goes on writing. */
function Time({
  testId,
  room,
  row,
  isBack = false,
  now,
  onClose,
  onDone,
}: ActProps & { row?: RoomRow; isBack?: boolean }) {
  const [minutes, setMinutes] = useState(10);
  const [openedAt] = useState(now);
  const options = {
    onSuccess: () => {
      toast.done(
        row
          ? isBack
            ? `${firstName(row.name)} can go on writing`
            : `${firstName(row.name)} has ${minutes} minutes more`
          : `Everybody has ${minutes} minutes more`,
      );
      onDone();
    },
    onError: (error: unknown) => toast.failed("give more time", error),
  };
  const give = api.papers.giveTime.useMutation(options);
  const letIn = api.papers.letIn.useMutation(options);
  const name = row && firstName(row.name);
  const back = new Date(openedAt + minutes * MINUTE);
  const keepsOwnEnd = Boolean(row?.ownEnd && row.ownEnd > back);
  const end = isBack
    ? keepsOwnEnd
      ? row!.ownEnd
      : back
    : row
      ? row.endsAt && new Date(row.endsAt.getTime() + minutes * MINUTE)
      : room.closesAt && new Date(room.closesAt.getTime() + minutes * MINUTE);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isBack
              ? `Let ${name} back in`
              : name
                ? `More time for ${name}`
                : "More time for all"}
          </DialogTitle>
          <DialogDescription>
            {isBack
              ? `${row?.handedInAt ? `${name} handed in at ${atTime(row.handedInAt)}. ` : ""}The answers are still there, and ${name} can go on writing.`
              : row
                ? row.stand === "writing"
                  ? `${name} sees it at once.`
                  : `${name} has not started yet and gets it from the beginning.`
                : "For everybody who is writing now, and for those who start later."}
          </DialogDescription>
        </DialogHeader>
        <div>
          <div role="radiogroup" aria-label="Minutes" className="flex gap-2">
            {LENGTHS.map((length) => (
              <button
                key={length}
                type="button"
                role="radio"
                aria-checked={length === minutes}
                onClick={() => setMinutes(length)}
                className={cn(
                  "h-10.5 flex-1 cursor-pointer rounded-full text-[0.9375rem] font-semibold transition-colors duration-150",
                  length === minutes
                    ? "bg-primary text-primary-foreground"
                    : "bg-soft hover:bg-track",
                )}
              >
                {length}
                {length === LENGTHS[LENGTHS.length - 1] && " min"}
              </button>
            ))}
          </div>
          <p className="text-muted-foreground mt-3.5 text-[0.90625rem]">
            {end &&
              (isBack
                ? keepsOwnEnd
                  ? `Until ${atTime(end)}, as before. No time is lost. `
                  : `Until ${atTime(end)} then. `
                : row
                  ? `Until ${atTime(end)} then. `
                  : `It closes at ${atTime(end)} then. Everybody sees it at once.`)}
            {row && "It stands in the record, with your name."}
          </p>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={give.isPending || letIn.isPending}
            onClick={() =>
              isBack
                ? letIn.mutate({ testId, username: row!.username, minutes })
                : give.mutate({ testId, username: row?.username, minutes })
            }
          >
            {isBack ? "Let back in" : `Give ${minutes} minutes`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function End({
  testId,
  room,
  row,
  onClose,
  onDone,
}: ActProps & { row?: RoomRow }) {
  const end = api.papers.end.useMutation({
    onSuccess: ({ ended }) => {
      toast.done(
        row
          ? `Handed in for ${firstName(row.name)}`
          : ended > 0
            ? `Handed in for ${plural(ended, "student")}`
            : "The test is closed",
      );
      onDone();
    },
    onError: (error) => toast.failed("end the test", error),
  });
  const { writing } = room.counts;
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {row ? `End for ${firstName(row.name)}?` : "End for all?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {row
              ? `What ${firstName(row.name)} has written until now is handed in. You can let ${firstName(row.name)} back in afterwards.`
              : `${writing > 0 ? `${plural(writing, "student")} ${writing === 1 ? "is" : "are"} still writing. What they have written until now is handed in. ` : ""}Nobody can start any more.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => end.mutate({ testId, username: row?.username })}
          >
            {row ? `End for ${firstName(row.name)}` : "End for all"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What was chosen in the room, as a dialog. */
export function RoomDialog({ act, ...props }: ActProps & { act: Act }) {
  switch (act.what) {
    case "tell":
      return <Tell {...props} />;
    case "time":
      return <Time {...props} row={act.row} />;
    case "back":
      return <Time {...props} row={act.row} isBack />;
    case "end":
      return <End {...props} row={act.row} />;
  }
}
