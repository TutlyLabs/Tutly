"use client";

import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import {
  CircleAlert,
  Copy,
  Download,
  Ellipsis,
  FileText,
  Pin,
  PinOff,
  Reply,
  Trash2,
} from "lucide-react";

import { useLongPress } from "@/hooks/use-long-press";
import { haptics } from "@/lib/haptics";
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
import { countReactions, toggleMine } from "./chats";
import { MessageText } from "./MessageText";
import { plainText } from "./text";

interface Action {
  words: string;
  Icon: LucideIcon;
  run: () => void;
  isBad?: boolean;
}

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

export function FileLink({ href, name }: { href: string; name: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${name}`}
      className="flex min-w-0 items-center gap-3 py-0.75 md:min-w-72"
    >
      <FileText className="size-5.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-[0.90625rem] font-[550]">
        {name}
      </span>
      <Download className="size-4.5 shrink-0" aria-hidden />
    </a>
  );
}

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
    return <FileLink href={content} name={fileName} />;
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
  onReport,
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
  onReport: (message: Message) => void;
  onJump: (messageId: string) => void;
  /** Done once the messages are here again. */
  onChanged: () => Promise<void>;
}) {
  const [isOpen, setOpen] = useState(false);
  const [isHeld, setHeld] = useState(false);
  const hold = useLongPress(() => {
    void haptics.medium();
    setHeld(true);
  });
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

  // Until then, it already looks like it will.
  if (message.deletedAt || remove.isPending) {
    return (
      <p
        data-message={messageId}
        className="text-muted-foreground text-small py-1 italic"
      >
        {message.byCollege
          ? "The college deleted this message"
          : "This message was deleted"}
      </p>
    );
  }

  const counted = countReactions(message.reactions, myId);
  const reactions = react.isPending
    ? toggleMine(counted, react.variables.emoji)
    : counted;
  const mayChange = isMine || isAdmin;
  const copy = () =>
    void navigator.clipboard.writeText(content).then(
      () => toast.copied(),
      () => toast.failed("copy it"),
    );
  const actions: Action[] = [
    ...(canPost
      ? [{ words: "Reply", Icon: Reply, run: () => onReply(message) }]
      : []),
    ...(type === "TEXT" ? [{ words: "Copy text", Icon: Copy, run: copy }] : []),
    ...(mayChange
      ? [
          {
            words: isPinned ? "Take down" : "Pin on top",
            Icon: isPinned ? PinOff : Pin,
            run: () => pin.mutate({ messageId }),
          },
          {
            words: "Delete",
            Icon: Trash2,
            run: () => remove.mutate({ messageId }),
            isBad: true,
          },
        ]
      : []),
    ...(isMine
      ? []
      : [
          {
            words: "Report to the college",
            Icon: CircleAlert,
            run: () => onReport(message),
          },
        ]),
  ];
  const reactWith = (emoji: string) => react.mutate({ messageId, emoji });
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
            // The phone would select words while the finger rests there.
            "pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]",
            "outline-foreground outline-0 transition-[outline-width] duration-300",
            isMarked && "outline-2",
          )}
          {...hold}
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
                  onSelect={() => reactWith(emoji)}
                  aria-label={`React with ${emoji}`}
                  className="grid size-10 place-items-center rounded-full p-0 text-xl"
                >
                  {emoji}
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            {actions.map(({ words, Icon, run, isBad }) => (
              <DropdownMenuItem
                key={words}
                variant={isBad ? "destructive" : "default"}
                onSelect={run}
              >
                <Icon aria-hidden />
                {words}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <HeldMenu
        isOpen={isHeld}
        onClose={() => setHeld(false)}
        actions={actions}
        onReact={reactWith}
      />
      {reactions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {reactions.map(({ emoji, count, names, isMine: mine }) => (
            <button
              key={emoji}
              type="button"
              title={names}
              aria-pressed={mine}
              aria-label={`${emoji} ${count}: ${names}`}
              onClick={() => reactWith(emoji)}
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

/** The same on a phone: it comes from below, so the message stays in sight. */
function HeldMenu({
  isOpen,
  onClose,
  actions,
  onReact,
}: {
  isOpen: boolean;
  onClose: () => void;
  actions: Action[];
  onReact: (emoji: string) => void;
}) {
  const choose = (run: () => void) => () => {
    onClose();
    run();
  };
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-keeps-keyboard
        showCloseButton={false}
        className="gap-2 sm:max-w-sm"
      >
        <DialogTitle className="sr-only">What to do with it</DialogTitle>
        <div className="flex justify-between pb-2">
          {SIGNS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={choose(() => onReact(emoji))}
              aria-label={`React with ${emoji}`}
              className="bg-soft dark:bg-track grid size-12 cursor-pointer place-items-center rounded-full text-2xl"
            >
              {emoji}
            </button>
          ))}
        </div>
        <ul>
          {actions.map(({ words, Icon, run, isBad }) => (
            <li key={words}>
              <button
                type="button"
                onClick={choose(run)}
                className={cn(
                  "flex h-12.5 w-full cursor-pointer items-center gap-3.5 rounded-xl px-1.5 text-left text-base font-[550]",
                  isBad && "text-danger",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {words}
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

const ROUND =
  "text-muted-foreground hover:text-foreground hover:bg-track grid size-8 cursor-pointer place-items-center rounded-full transition-colors duration-150";
