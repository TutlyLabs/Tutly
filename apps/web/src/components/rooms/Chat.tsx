"use client";

import { useEffect, useRef, useState } from "react";
import { Send, ThumbsUp, Trash2 } from "lucide-react";

import { randomKey } from "@/lib/idempotency-key";
import { firstName } from "@/lib/rooms/words";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import type { OpenRoom } from "./RoomProvider";
import { HEADING } from "./Work";

type Message = RouterOutputs["rooms"]["messages"][number];
type Person = OpenRoom["people"][number];

const MOST = 2000;

function Bubble({
  message: { id, text, isDeleted, likes, isLiked },
  isMine,
  onLike,
  onDelete,
}: {
  message: Message;
  isMine: boolean;
  onLike: (on: boolean) => void;
  onDelete: () => void;
}) {
  if (isDeleted)
    return (
      <p className="text-muted-foreground text-sm italic">Deleted message</p>
    );
  return (
    <div className="group/bubble max-w-full" data-message={id}>
      <div
        className={cn("flex items-center gap-1", isMine && "flex-row-reverse")}
      >
        <p
          className={cn(
            "rounded-2xl px-3.5 py-2 text-[0.9375rem] leading-[1.4] break-words whitespace-pre-line",
            isMine
              ? "bg-track rounded-tr-md"
              : "bg-background dark:bg-raised rounded-tl-md",
          )}
        >
          {text}
        </p>
        <button
          type="button"
          aria-label={isMine ? "Delete" : isLiked ? "Take it back" : "Like"}
          onClick={isMine ? onDelete : () => onLike(!isLiked)}
          className="text-muted-foreground hover:text-foreground grid size-8 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity duration-150 focus-visible:opacity-100 md:opacity-0 md:group-hover/bubble:opacity-100 [&_svg]:size-4"
        >
          {isMine ? <Trash2 aria-hidden /> : <ThumbsUp aria-hidden />}
        </button>
      </div>
      {likes > 0 && (
        <span
          className={cn(
            "bg-track mt-1 inline-flex h-6.5 items-center gap-1.25 rounded-full px-2.25 text-[0.8125rem] font-medium",
            isLiked && "ring-foreground ring-[1.5px]",
          )}
        >
          <ThumbsUp className="size-3.5" aria-hidden />
          {likes}
          <span className="sr-only">{likes === 1 ? "like" : "likes"}</span>
        </span>
      )}
    </div>
  );
}

/** Open in the break. The server closes it when the round starts. */
export function Chat({
  room,
  meId,
  until,
}: {
  room: OpenRoom;
  meId: string;
  /** "until 8:05 pm" */
  until: string | null;
}) {
  const { id: roomId, people } = room;
  const utils = api.useUtils();
  const { data: messages } = api.rooms.messages.useQuery(
    { roomId },
    { retry: false },
  );
  const [text, setText] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const refresh = () => utils.rooms.messages.invalidate({ roomId });
  const say = api.rooms.say.useMutation({
    onSuccess: refresh,
    onError: (error, sent) => {
      // The words are not lost.
      setText((now) => now || sent.text);
      toast.failed("send the message", error);
    },
  });
  const like = api.rooms.like.useMutation({ onSettled: refresh });
  const unsay = api.rooms.unsay.useMutation({ onSettled: refresh });
  const last = messages?.at(-1)?.id;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last]);

  const byId = new Map(people.map((one): [string, Person] => [one.id, one]));
  return (
    <>
      <h2 className={cn(HEADING, "flex items-baseline justify-between")}>
        Chat
        {until && (
          <span className="text-muted-foreground text-sm font-normal">
            {until}
          </span>
        )}
      </h2>
      <ol
        ref={list}
        aria-live="polite"
        className="-mx-1 mt-3 flex min-h-48 flex-col gap-1.5 overflow-y-auto px-1 max-lg:max-h-96 lg:grow lg:basis-0"
      >
        <li className="mt-auto" aria-hidden />
        {messages?.length === 0 && (
          <li className="text-muted-foreground pb-3 text-center text-[0.90625rem]">
            Say hello. It closes when the next round starts.
          </li>
        )}
        {messages?.map((message, index) => {
          const isMine = message.by === meId;
          const isNext = messages[index - 1]?.by === message.by;
          const person = byId.get(message.by);
          const bubble = (
            <Bubble
              message={message}
              isMine={isMine}
              onLike={(on) => like.mutate({ messageId: message.id, on })}
              onDelete={() => unsay.mutate({ messageId: message.id })}
            />
          );
          if (isMine)
            return (
              <li key={message.id} className="flex justify-end pl-10">
                {bubble}
              </li>
            );
          return (
            <li
              key={message.id}
              className={cn("flex gap-2.5 pr-4", !isNext && "mt-2.5")}
            >
              {isNext ? (
                <span className="w-8 shrink-0" />
              ) : (
                <PersonAvatar
                  accountId={message.by}
                  src={person?.image}
                  size={32}
                />
              )}
              <div className="min-w-0">
                {!isNext && (
                  <p className="mb-0.75 text-sm font-semibold">
                    {person ? firstName(person.name) : "Somebody who has left"}
                  </p>
                )}
                {bubble}
              </div>
            </li>
          );
        })}
      </ol>
      <form
        className="bg-background dark:bg-raised mt-3 -mr-1.5 -ml-1.5 flex min-h-12 items-end gap-1 rounded-3xl py-1.5 pr-1.5 pl-4"
        onSubmit={(event) => {
          event.preventDefault();
          const words = text.trim();
          if (!words) return;
          say.mutate({ roomId, text: words, idempotencyKey: randomKey() });
          setText("");
        }}
      >
        <textarea
          rows={1}
          value={text}
          maxLength={MOST}
          aria-label="Write to the room"
          placeholder="Write to the room"
          enterKeyHint="send"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey) return;
            if (event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
          className="placeholder:text-muted-foreground field-sizing-content max-h-28 min-w-0 flex-1 resize-none bg-transparent py-1.75 leading-[1.4] outline-none max-md:text-base"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!text.trim()}
          className="bg-foreground text-background grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity duration-150 disabled:cursor-default disabled:opacity-40 [&_svg]:size-4.25"
        >
          <Send aria-hidden />
        </button>
      </form>
    </>
  );
}
