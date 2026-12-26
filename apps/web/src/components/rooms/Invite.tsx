"use client";

import { Copy, Send } from "lucide-react";

import { getPreviewUrl } from "@/lib/constants";
import { roomPath } from "@/lib/rooms/hrefs";
import { meetWords } from "@/lib/rooms/words";
import { capital, onDay, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { toast } from "@tutly/ui/toast";

import type { OpenRoom } from "./RoomProvider";

export const addressOf = (key: string) =>
  `${(getPreviewUrl() || window.location.origin).replace(/\/$/, "")}${roomPath(key)}`;

export async function copyLink(key: string) {
  try {
    await navigator.clipboard.writeText(addressOf(key));
    toast.copied("link");
  } catch {
    toast.failed("copy the link");
  }
}

/** With the words a friend reads first. */
export async function sendLink(key: string, title: string, text: string) {
  if (!navigator.share) return copyLink(key);
  try {
    await navigator.share({ title, text, url: addressOf(key) });
  } catch {
    // Closed without sending.
  }
}

export const inviteWords = (
  { name, purpose, startsAt }: Pick<OpenRoom, "name" | "purpose" | "startsAt">,
  by: string,
  now: Date,
) => {
  const when = startsAt && startsAt > now ? meetWords(startsAt, now) : "Now";
  return {
    title: purpose ? `${when}: ${purpose}` : when,
    text: `${by} keeps a seat for you in ${name}.`,
  };
};

/** The link, how long it works, and a new one when it is over. */
export function InviteLink({
  room,
  by,
  now,
}: {
  room: OpenRoom;
  by: string;
  now: Date;
}) {
  const { id: roomId, link } = room;
  const utils = api.useUtils();
  const renew = api.rooms.renewLink.useMutation({
    onSuccess: () => utils.rooms.get.invalidate({ roomId }),
    onError: (error) => toast.failed("make a link", error),
  });
  if (!link)
    return (
      <Button
        variant="secondary"
        className="mt-3.5 w-full"
        disabled={renew.isPending}
        onClick={() => renew.mutate({ roomId })}
      >
        Make a new link
      </Button>
    );
  const { title, text } = inviteWords(room, by, now);
  return (
    <>
      <div className="bg-track mt-3.5 flex h-12 min-w-0 items-center gap-2 rounded-(--field-radius) pr-1.75 pl-3.5">
        <span className="min-w-0 flex-1 truncate">
          {addressOf(link.key).replace(/^https?:\/\//, "")}
        </span>
        <Button
          size="sm"
          variant="secondary"
          className="bg-background dark:bg-raised"
          onClick={() => void copyLink(link.key)}
        >
          <Copy />
          Copy
        </Button>
      </div>
      <Button
        variant="secondary"
        className="bg-track mt-2.5 w-full"
        onClick={() => void sendLink(link.key, title, `${title}. ${text}`)}
      >
        <Send />
        Send to a friend
      </Button>
      <p className="text-muted-foreground mt-3 text-center text-sm">
        {`The link works until ${untilDay(link.endsAt, now)}.`}
      </p>
    </>
  );
}

const untilDay = (at: Date, now: Date) =>
  `${onDay(at, now).replace(/^on /, "")}, ${timeOfDay(at)}`;

/** Before they meet: what the friends get. */
export function InvitePanel(props: { room: OpenRoom; by: string; now: Date }) {
  const { startsAt, purpose } = props.room;
  return (
    <>
      <h2 className="text-base font-semibold tracking-[-0.015em]">
        {startsAt
          ? inviteWords(props.room, props.by, props.now).title
          : capital(purpose || "invite your friends")}
      </h2>
      <p className="text-muted-foreground mt-0.5 leading-[1.45]">
        {startsAt
          ? "Send the link to your friends. Whoever is coming has a seat here."
          : "Whoever is in your college and has the link can sit down."}
      </p>
      <InviteLink {...props} />
    </>
  );
}

export function InviteDialog({
  isOpen,
  onClose,
  ...props
}: {
  isOpen: boolean;
  onClose: () => void;
  room: OpenRoom;
  by: string;
  now: Date;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a friend</DialogTitle>
          <DialogDescription className="text-base">
            Up to eight people of your college. Only who has the link finds the
            room.
          </DialogDescription>
        </DialogHeader>
        <div>
          <InviteLink {...props} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
