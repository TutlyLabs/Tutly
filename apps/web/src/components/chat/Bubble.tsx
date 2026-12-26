"use client";

import { useState } from "react";
import {
  Copy,
  Download,
  Ellipsis,
  FileText,
  Pin,
  PinOff,
  Reply,
  Trash2,
} from "lucide-react";

import { api } from "@/trpc/react";
import { Dialog, DialogContent, DialogTitle } from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import type { Message } from "./chats";
import { countReactions } from "./chats";
import { MessageText } from "./MessageText";
import { plainText } from "./text";

const SIGNS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const fileNameOf = ({ metadata }: Pick<Message, "metadata">) => {
  const name =
    metadata && typeof metadata === "object" && "fileName" in metadata
      ? metadata.fileName
      : null;
  return typeof name === "string" ? name : "File";
};

export const bubbleClass = (isMine: boolean) =>
  cn(
    "w-fit max-w-full min-w-0 px-3.5 py-2.25 leading-[1.45]",
    isMine
      ? "bg-bubble rounded-[1rem_0.375rem_1rem_1rem]"
      : "bg-background dark:bg-raised rounded-[0.375rem_1rem_1rem]",
  );

/** What is inside, also of a message that is still on its way. */
export function Content({
  type,
  content,
  fileName,
}: {
  type: string;
  content: string;
  fileName: string;
}) {
  const [isLarge, setLarge] = useState(false);
  if (type === "IMAGE") {
    return (
      <>
        <button
          type="button"
          onClick={() => setLarge(true)}
          aria-label={`Show ${fileName} large`}
          className="-mx-2 -my-0.75 block cursor-zoom-in"
        >
          <img
            src={content}
            alt={fileName}
            loading="lazy"
            className="max-h-72 max-w-full rounded-xl object-contain"
          />
        </button>
        <Dialog open={isLarge} onOpenChange={setLarge}>
          <DialogContent className="w-fit max-w-[92vw] sm:max-w-[92vw]">
            <DialogTitle className="truncate pr-9 text-base">
              {fileName}
            </DialogTitle>
            <img
              src={content}
              alt={fileName}
              className="max-h-[78dvh] max-w-full justify-self-center rounded-xl object-contain"
            />
          </DialogContent>
        </Dialog>
      </>
    );
  }
  if (type === "FILE") {
    return (
      <a
        href={content}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${fileName}`}
        className="flex min-w-0 items-center gap-3 py-0.75 md:min-w-72"
      >
        <FileText className="size-5.5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[0.90625rem] font-[550]">
          {fileName}
        </span>
        <Download className="size-4.5 shrink-0" aria-hidden />
      </a>
    );
  }
  return <MessageText content={content} />;
}

export function Bubble({
  message,
  myId,
  isMine,
  isAdmin,
  canPost,
  isMarked,
  onReply,
  onJump,
  onChanged,
}: {
  message: Message;
  myId: string;
  isMine: boolean;
  isAdmin: boolean;
  canPost: boolean;
  /** Somebody just jumped here. */
  isMarked: boolean;
  onReply: (message: Message) => void;
  onJump: (messageId: string) => void;
  onChanged: () => void;
}) {
  const [isOpen, setOpen] = useState(false);
  const { id: messageId, content, type, replyTo, isPinned } = message;
  const done = { onSuccess: onChanged };
  const react = api.chat.toggleReaction.useMutation({
    ...done,
    onError: () => toast.failed("add it"),
  });
  const pin = api.chat.togglePin.useMutation({
    ...done,
    onError: () => toast.failed("pin the message"),
  });
  const remove = api.chat.deleteMessage.useMutation({
    ...done,
    onError: () => toast.failed("delete the message"),
  });

  if (message.deletedAt) {
    return (
      <p
        data-message={messageId}
        className="text-muted-foreground text-small py-1 italic"
      >
        This message was deleted
      </p>
    );
  }

  const reactions = countReactions(message.reactions, myId);
  const mayChange = isMine || isAdmin;
  return (
    <div
      data-message={messageId}
      className={cn(
        "group/bubble flex max-w-full flex-col",
        isMine ? "items-end" : "items-start",
      )}
    >
      <div
        className={cn(
          "flex max-w-full items-center gap-1",
          isMine && "flex-row-reverse",
        )}
      >
        <div
          className={cn(
            bubbleClass(isMine),
            "outline-foreground outline-0 transition-[outline-width] duration-300",
            isMarked && "outline-2",
          )}
          onClick={(event) => {
            const isTouch = window.matchMedia("(hover: none)").matches;
            const isFree = !(event.target as Element).closest("a,button");
            if (isTouch && isFree) setOpen(true);
          }}
        >
          {replyTo && (
            <button
              type="button"
              onClick={() => onJump(replyTo.id)}
              className="border-muted-foreground mt-0.5 mb-1.5 block max-w-full cursor-pointer border-l-3 pl-2.5 text-left text-[0.84375rem] opacity-80"
            >
              <b className="block truncate font-semibold">
                {replyTo.sender.name}
              </b>
              <span className="line-clamp-2 break-words">
                {replyTo.type === "IMAGE"
                  ? "Photo"
                  : replyTo.type === "FILE"
                    ? fileNameOf(replyTo)
                    : plainText(replyTo.content)}
              </span>
            </button>
          )}
          <Content {...{ type, content }} fileName={fileNameOf(message)} />
        </div>
        <DropdownMenu open={isOpen} onOpenChange={setOpen} modal={false}>
          <div
            className={cn(
              "flex shrink-0 transition-opacity duration-150 group-hover/bubble:opacity-100 focus-within:opacity-100 has-data-[state=open]:opacity-100 max-md:w-0 max-md:overflow-hidden md:opacity-0",
              isMine && "flex-row-reverse",
            )}
          >
            {canPost && (
              <button
                type="button"
                onClick={() => onReply(message)}
                aria-label="Reply"
                className={ROUND}
              >
                <Reply className="size-4.25" aria-hidden />
              </button>
            )}
            <DropdownMenuTrigger aria-label="More" className={ROUND}>
              <Ellipsis className="size-4.25" aria-hidden />
            </DropdownMenuTrigger>
          </div>
          <DropdownMenuContent
            align={isMine ? "end" : "start"}
            data-keeps-keyboard
          >
            <div className="flex px-0.5 pb-1">
              {SIGNS.map((emoji) => (
                <DropdownMenuItem
                  key={emoji}
                  onSelect={() => react.mutate({ messageId, emoji })}
                  aria-label={`React with ${emoji}`}
                  className="grid size-10 place-items-center rounded-full p-0 text-xl"
                >
                  {emoji}
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            {canPost && (
              <DropdownMenuItem onSelect={() => onReply(message)}>
                <Reply aria-hidden />
                Reply
              </DropdownMenuItem>
            )}
            {type === "TEXT" && (
              <DropdownMenuItem
                onSelect={() =>
                  void navigator.clipboard.writeText(content).then(
                    () => toast.copied(),
                    () => toast.failed("copy it"),
                  )
                }
              >
                <Copy aria-hidden />
                Copy text
              </DropdownMenuItem>
            )}
            {mayChange && (
              <DropdownMenuItem onSelect={() => pin.mutate({ messageId })}>
                {isPinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
                {isPinned ? "Take down" : "Pin on top"}
              </DropdownMenuItem>
            )}
            {mayChange && (
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => remove.mutate({ messageId })}
              >
                <Trash2 aria-hidden />
                Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {reactions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {reactions.map(({ emoji, count, names, isMine: mine }) => (
            <button
              key={emoji}
              type="button"
              title={names}
              aria-pressed={mine}
              aria-label={`${emoji} ${count}: ${names}`}
              onClick={() => react.mutate({ messageId, emoji })}
              className={cn(
                "bg-track flex h-6.5 cursor-pointer items-center gap-1.25 rounded-full px-2.5 text-[0.8125rem] font-[550]",
                mine && "ring-foreground ring-[1.5px] ring-inset",
              )}
            >
              <span aria-hidden>{emoji}</span>
              {count}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const ROUND =
  "text-muted-foreground hover:text-foreground hover:bg-track grid size-8 cursor-pointer place-items-center rounded-full transition-colors duration-150";
