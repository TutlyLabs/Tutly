"use client";

import { useId, useState } from "react";

import { firstName } from "@/lib/rooms/words";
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
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Skeleton } from "@tutly/ui/skeleton";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

export interface Reported {
  roomId: string;
  /** Asked for in the dialog when nobody was chosen. */
  userId?: string;
}

/** About a person of a room, also after one of the two has gone. */
export function ReportFromRoom({
  about,
  onClose,
}: {
  about: Reported | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={about !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {about && <Ask about={about} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Ask({
  about: { roomId, userId },
  onClose,
}: {
  about: Reported;
  onClose: () => void;
}) {
  const field = useId();
  const [reason, setReason] = useState("");
  const [chosen, setChosen] = useState(userId);
  const { data: met } = api.rooms.met.useQuery({ roomId });
  const people = userId ? met?.filter(({ id }) => id === userId) : met;
  const person = met?.find(({ id }) => id === chosen);
  const report = api.rooms.report.useMutation({
    onSuccess: ({ isNew }) => {
      toast.done(
        isNew ? "Reported to the college" : "You have reported it already",
      );
      onClose();
    },
    onError: (error) => toast.failed("send the report", error),
  });
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen && !report.isPending)
          report.mutate({ roomId, userId: chosen, reason });
      }}
    >
      <DialogHeader>
        <DialogTitle>Report to the college?</DialogTitle>
        <DialogDescription className="text-base">
          The college reads it, with the last ten messages of the room.
        </DialogDescription>
      </DialogHeader>
      {people?.length === 0 ? (
        <p>Nobody else was in this room.</p>
      ) : (
        <fieldset>
          <legend className="sr-only">Who is it about?</legend>
          <div className="-mx-2">
            {people?.map(({ id, name, image }) => (
              <label
                key={id}
                className="has-checked:bg-soft has-focus-visible:outline-ring rounded-item flex min-h-13 cursor-pointer items-center gap-3 px-2 has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="about"
                  checked={chosen === id}
                  onChange={() => setChosen(id)}
                  className="sr-only"
                />
                <PersonAvatar accountId={id} src={image} size={36} />
                <span className="truncate font-semibold">{name}</span>
              </label>
            )) ?? <Skeleton className="h-13 rounded-2xl" />}
          </div>
        </fieldset>
      )}
      <div>
        <Label htmlFor={field}>What happened?</Label>
        <Textarea
          id={field}
          value={reason}
          maxLength={500}
          onChange={(event) => setReason(event.target.value)}
          className="mt-2 min-h-21"
        />
        <p className="text-muted-foreground mt-2.5 min-h-5 text-sm">
          {person &&
            `${firstName(person.name)} does not learn who reported it.`}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!chosen || report.isPending}>
          Report
        </Button>
      </DialogFooter>
    </form>
  );
}
