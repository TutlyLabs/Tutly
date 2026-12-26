"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Send } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { copyLink, inviteWords, sendLink } from "@/components/rooms/Invite";
import { createIdempotencyKeys } from "@/lib/idempotency-key";
import { useNow } from "@/lib/planner/use-now";
import { roomHref } from "@/lib/rooms/hrefs";
import { firstName, meetWords, usualTime } from "@/lib/rooms/words";
import { onDay, timeOfDay } from "@/lib/when";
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
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { toast } from "@tutly/ui/toast";

const DAY_MS = 24 * 60 * 60_000;
const INDIA_MS = 330 * 60_000;

/** "2026-12-26T20:00" in India, for the field of the browser. */
const fieldOf = (at: Date) =>
  new Date(at.getTime() + INDIA_MS).toISOString().slice(0, 16);

export function NewRoom({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-125">
        <Form />
      </DialogContent>
    </Dialog>
  );
}

type When = "now" | "usual" | "other";

/** Name, time and link on one card. */
function Form() {
  const id = useId();
  const router = useRouter();
  const now = useNow();
  const { user } = useAuthSession();
  const [keys] = useState(createIdempotencyKeys);
  const [usual] = useState(() => usualTime(now));
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [when, setWhen] = useState<When>("usual");
  const [other, setOther] = useState(() => fieldOf(usual));
  const make = api.rooms.make.useMutation({
    onError: (error) => toast.failed("make the room", error),
  });

  const otherAt = new Date(`${other}:00+05:30`);
  const startsAt = when === "now" ? null : when === "usual" ? usual : otherAt;
  const isTimeRight =
    startsAt === null || (!Number.isNaN(startsAt.getTime()) && startsAt > now);
  const shown = name.trim() || "your room";
  const { title, text } = inviteWords(
    { name: shown, purpose, startsAt: isTimeRight ? startsAt : null },
    firstName(user?.name ?? ""),
    now,
  );
  const linkEnds = new Date((startsAt ?? now).getTime() + DAY_MS);
  const canMake = name.trim() !== "" && isTimeRight && !make.isPending;

  async function begin(share: (key: string) => Promise<void>) {
    if (!canMake) return;
    const input = { name: name.trim(), purpose: purpose.trim(), startsAt };
    const made = await make
      .mutateAsync({ ...input, idempotencyKey: keys.keyFor(input) })
      .catch(() => null);
    if (!made) return;
    await share(made.key);
    router.push(roomHref(made.id));
  }

  const choices: [When, string][] = [
    ["now", "Now"],
    ["usual", meetWords(usual, now)],
    ["other", "Another time"],
  ];
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        void begin((key) => sendLink(key, title, `${title}. ${text}`));
      }}
    >
      <DialogHeader>
        <DialogTitle>New room</DialogTitle>
        <DialogDescription className="sr-only">
          A name, a time and a link for your friends.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4.5">
        <div>
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={60}
            placeholder="Hostel B, night shift"
            onChange={(event) => setName(event.target.value)}
            className="mt-2"
          />
        </div>
        <div>
          <Label htmlFor={`${id}-purpose`}>What for</Label>
          <Input
            id={`${id}-purpose`}
            value={purpose}
            maxLength={80}
            placeholder="DBMS"
            onChange={(event) => setPurpose(event.target.value)}
            className="mt-2"
          />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">When</legend>
          <div className="flex flex-wrap gap-1.5">
            {choices.map(([value, label]) => (
              <label
                key={value}
                className="bg-soft text-muted-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:outline-ring grid h-10 cursor-pointer place-items-center rounded-full px-3.5 text-[0.90625rem] font-[550] outline-offset-2 has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="when"
                  checked={when === value}
                  onChange={() => setWhen(value)}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
          {when === "other" && (
            <>
              <Input
                type="datetime-local"
                aria-label="Day and time"
                value={other}
                min={fieldOf(now)}
                onChange={(event) => setOther(event.target.value)}
                className="mt-3 w-auto"
              />
              {!isTimeRight && (
                <p className="text-destructive mt-1.5 text-sm">
                  Choose a time that is still to come.
                </p>
              )}
            </>
          )}
        </fieldset>
        <div>
          <p className="text-muted-foreground text-[0.84375rem]">
            Your friends get this
          </p>
          <p className="bg-panel dark:bg-track mt-1.5 rounded-2xl rounded-bl-md px-4 py-3 text-[0.90625rem] leading-[1.45]">
            <b className="block text-[0.9375rem] font-semibold">{title}</b>
            {text}
          </p>
        </div>
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="secondary"
          disabled={!canMake}
          onClick={() => void begin(copyLink)}
        >
          <Copy />
          Copy the link
        </Button>
        <Button type="submit" disabled={!canMake}>
          <Send />
          Send to friends
        </Button>
      </DialogFooter>
      <p className="text-muted-foreground -mt-1 text-center text-sm">
        {isTimeRight &&
          `The link works until ${onDay(linkEnds, now).replace(/^on /, "")}, ${timeOfDay(linkEnds)}.`}
      </p>
    </form>
  );
}
