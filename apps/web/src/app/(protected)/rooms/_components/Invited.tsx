"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Eye, ShieldCheck, Timer } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import type { SeatAtTable } from "@/components/rooms/Table";
import { Table } from "@/components/rooms/Table";
import { useHeading } from "@/components/shell/heading";
import { LinkIsOver } from "@/components/track/LinkIsOver";
import { useNow } from "@/lib/planner/use-now";
import { roomHref, ROOMS } from "@/lib/rooms/hrefs";
import { meetWords, untilWords } from "@/lib/rooms/words";
import { timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";

const FACTS = [
  [Eye, "Your friends see your name, your picture and what you work on."],
  [Timer, "One timer for all, then a break with a chat."],
  [ShieldCheck, "No camera and no microphone. You can leave at any time."],
] as const;

/** What a friend sees behind the link. */
export default function Invited() {
  useHeading("Rooms", ROOMS);
  const router = useRouter();
  const now = useNow();
  const utils = api.useUtils();
  const { user } = useAuthSession();
  const key = useSearchParams().get("key") ?? "";
  const { data, isError } = api.rooms.invite.useQuery(
    { key },
    { enabled: key !== "", retry: false },
  );
  const refresh = () =>
    Promise.all([
      utils.rooms.invite.invalidate(),
      utils.rooms.list.invalidate(),
    ]);
  const failed = (error: unknown) => toast.failed("send your answer", error);
  const take = api.rooms.take.useMutation({
    onSuccess: async ({ id }) => {
      await refresh();
      if (!isLater) router.replace(roomHref(id));
    },
    onError: failed,
  });
  const answer = api.rooms.answer.useMutation({
    onSuccess: async () => {
      await refresh();
      router.replace(ROOMS);
    },
    onError: failed,
  });

  if (isError || !key) return <LinkIsOver />;
  if (!data)
    return <Skeleton className="rounded-panel mx-auto h-120 max-w-115" />;
  const { id, name, by, purpose, startsAt, people, isFull, isMember } = data;
  const isLater = startsAt !== null && startsAt > now;
  const isComing = isMember && data.coming === true;
  const own: SeatAtTable = {
    id: user?.id ?? "me",
    label: "Your seat",
    image: user?.image,
    state: isComing ? "IN" : "PALE",
  };
  const seats: SeatAtTable[] = [
    ...(isFull ? [] : [own]),
    ...people
      .filter((one) => one.id !== user?.id && one.coming !== false)
      .map(
        (one): SeatAtTable => ({
          id: one.id,
          name: one.name,
          image: one.image,
          state: one.coming ? "IN" : "PALE",
          what: one.coming ? "Is coming" : "Invited",
        }),
      ),
  ];
  const isBusy = take.isPending || answer.isPending;
  const sentence = startsAt
    ? `${name}. ${meetWords(startsAt, now)}${purpose ? `: ${purpose}` : ""}.`
    : `${name}${purpose ? `: ${purpose}` : ""}.`;
  return (
    <div className="mx-auto grid max-w-115 justify-items-center pt-3.5 text-center">
      <Table seats={seats} isSmall>
        <p>
          <b className="block text-2xl leading-[1.2] font-[650] tracking-[-0.035em]">
            {isLater ? timeOfDay(startsAt) : "Now"}
          </b>
          {isLater && (
            <span className="text-muted-foreground text-[0.90625rem]">
              {untilWords(startsAt, now)}
            </span>
          )}
        </p>
      </Table>
      <h1 className="mt-2.5 text-[1.625rem] leading-[1.2] font-[650] tracking-[-0.035em]">
        {isFull
          ? "This room is full"
          : isComing && isLater
            ? `See you at ${timeOfDay(startsAt)}`
            : `${by} keeps a seat for you`}
      </h1>
      <p className="text-muted-foreground mt-1.5 text-base">
        {isFull
          ? `${name} has eight people. Ask ${by} for another one.`
          : sentence}
      </p>
      <div className="mt-5.5 flex gap-2 max-md:w-full max-md:*:flex-1 [&>[data-slot=button]]:h-11.5 [&>[data-slot=button]]:px-6">
        {isFull ? (
          <Button variant="secondary" onClick={() => router.replace(ROOMS)}>
            All rooms
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() =>
                isMember
                  ? answer.mutate({ roomId: id, coming: false })
                  : router.replace("/dashboard")
              }
            >
              {isComing && isLater ? "I cannot come" : "Not this time"}
            </Button>
            {isComing && isLater ? (
              <Button onClick={() => router.push(roomHref(id))}>
                Open the room
              </Button>
            ) : (
              <Button disabled={isBusy} onClick={() => take.mutate({ key })}>
                {isLater ? "I am coming" : "Sit down"}
              </Button>
            )}
          </>
        )}
      </div>
      <ul className="border-line mt-9 border-t pt-5 text-left">
        {FACTS.map(([Icon, words]) => (
          <li
            key={words}
            className="text-muted-foreground flex gap-3 py-1.75 text-[0.90625rem] leading-[1.45]"
          >
            <Icon className="mt-0.5 size-4.5 shrink-0" aria-hidden />
            {words}
          </li>
        ))}
      </ul>
    </div>
  );
}
