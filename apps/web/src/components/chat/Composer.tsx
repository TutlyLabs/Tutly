"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Paperclip, SendHorizontal, Smile, X } from "lucide-react";

import { useFileUpload } from "@/components/useFileUpload";
import { api } from "@/trpc/react";
import { FileType } from "@tutly/db/browser";
import { useDebounce } from "@tutly/hooks";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { cn } from "@tutly/utils";

import type { Message } from "./chats";
import type { Unsent } from "./use-messages";
import { plainText } from "./text";

const SUGGESTED = 5;
const MAX_LENGTH = 4_000;
const IMAGE = /\.(jpe?g|png|gif|webp|svg)$/i;
const FILES = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.txt";
const EMOJIS = [
  ...["😀", "😂", "😊", "😍", "🤔", "😅", "😮", "😢"],
  ...["👍", "👎", "👏", "🙏", "💪", "👋", "🤝", "✌️"],
  ...["❤️", "🔥", "🎉", "✅", "❌", "💡", "📚", "🚀"],
];

/** What was typed and not sent stays, also after opening another chat. */
const drafts = new Map<string, string>();

export interface ComposerHandle {
  /** Puts words there to go on writing. */
  start: (words: string) => void;
  focus: () => void;
}

export function Composer({
  ref,
  groupId,
  to,
  myId,
  replyTo,
  onNoReply,
  onSend,
}: {
  ref: React.Ref<ComposerHandle>;
  groupId: string;
  /** Who reads it, as in "Write to 442 people". */
  to: string;
  myId: string;
  replyTo: Message | null;
  onNoReply: () => void;
  onSend: (message: Omit<Unsent, "key" | "hasFailed">) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(() => drafts.get(groupId) ?? "");
  const [mention, setMention] = useState<{ from: number; word: string } | null>(
    null,
  );
  useEffect(() => {
    drafts.set(groupId, text);
  }, [groupId, text]);

  const write = (words: string, cursor = words.length) => {
    setText(words);
    setMention(null);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(cursor, cursor);
    });
  };
  useImperativeHandle(ref, () => ({
    start: (words) => write(words),
    focus: () => field.current?.focus(),
  }));

  const insert = (words: string, from?: number) => {
    const { selectionStart = text.length, selectionEnd = text.length } =
      field.current ?? {};
    const start = from ?? selectionStart;
    write(
      `${text.slice(0, start)}${words}${text.slice(selectionEnd)}`,
      start + words.length,
    );
  };

  const { uploadFile, isUploading, uploadPercent } = useFileUpload({
    fileType: FileType.ATTACHMENT,
    onUpload: async ({ name, publicUrl }) => {
      if (!publicUrl) return;
      onSend({
        content: publicUrl,
        type: IMAGE.test(name) ? "IMAGE" : "FILE",
        fileName: name,
        replyTo,
      });
    },
  });
  const picker = useRef<HTMLInputElement>(null);

  const send = () => {
    const content = text.trim();
    if (!content) return;
    onSend({ content, type: "TEXT", replyTo });
    setText("");
    setMention(null);
  };

  const people = useMentions(groupId, myId, mention?.word ?? null);
  const [chosen, setChosen] = useState(0);
  const choose = (username: string) => {
    if (mention) insert(`@${username} `, mention.from);
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (people.length > 0) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        setChosen((now) => (now + step + people.length) % people.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const person = people[chosen] ?? people[0];
        if (person) choose(person.username);
        return;
      }
    }
    if (event.key === "Escape") {
      if (mention) setMention(null);
      else onNoReply();
      return;
    }
    // On the keyboard of a phone, Enter starts a new line.
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (event.key === "Enter" && !event.shiftKey && !isTouch) {
      event.preventDefault();
      send();
    }
  };

  return (
    <form
      data-keeps-keyboard
      className="bg-background dark:bg-raised relative mx-2.5 mb-[max(0.75rem,env(safe-area-inset-bottom))] rounded-[1.5625rem] md:mx-3.5 md:mb-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {people.length > 0 && (
        <ul className="bg-raised shadow-float absolute bottom-full left-2 z-10 mb-2 w-72 max-w-[calc(100%-1rem)] rounded-2xl p-1.5">
          {people.map((person, index) => (
            <li key={person.id}>
              <button
                type="button"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(person.username)}
                className={cn(
                  "hover:bg-soft dark:hover:bg-track flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left",
                  index === chosen && "bg-soft dark:bg-track",
                )}
              >
                <PersonAvatar
                  accountId={person.id}
                  src={person.image}
                  size={28}
                />
                <span className="min-w-0 flex-1 truncate text-[0.90625rem] font-[550]">
                  {person.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {replyTo && (
        <div className="border-line flex items-center gap-3 border-b py-2 pr-2 pl-4.5 text-[0.84375rem]">
          <p className="text-muted-foreground min-w-0 flex-1 truncate">
            <b className="text-foreground font-semibold">
              {replyTo.sender.name}
            </b>{" "}
            {replyTo.type === "TEXT" ? plainText(replyTo.content) : "File"}
          </p>
          <button
            type="button"
            onClick={onNoReply}
            aria-label="Do not reply to it"
            className={ROUND}
          >
            <X className="size-4.25" aria-hidden />
          </button>
        </div>
      )}
      <div className="flex min-h-12.5 items-end gap-0.5 p-1.75">
        <input
          ref={picker}
          type="file"
          accept={FILES}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void uploadFile(file);
          }}
        />
        <button
          type="button"
          onClick={() => picker.current?.click()}
          disabled={isUploading}
          aria-label="Add a file"
          className={ROUND}
        >
          <Paperclip className="size-5" aria-hidden />
        </button>
        <textarea
          ref={field}
          rows={1}
          value={text}
          maxLength={MAX_LENGTH}
          aria-label={`Write to ${to}`}
          placeholder={
            isUploading ? `Uploading, ${uploadPercent ?? 0}%` : `Write to ${to}`
          }
          onChange={(event) => {
            const { value, selectionStart } = event.target;
            setText(value);
            const found = /(?:^|\s)@(\w*)$/.exec(
              value.slice(0, selectionStart),
            );
            const word = found?.[1];
            setChosen(0);
            setMention(
              word === undefined
                ? null
                : { word, from: selectionStart - word.length - 1 },
            );
          }}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            const [file] = event.clipboardData.files;
            if (!file) return;
            event.preventDefault();
            void uploadFile(file);
          }}
          className="placeholder:text-muted-foreground field-sizing-content max-h-40 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 leading-6 outline-none!"
        />
        <EmojiPicker onChoose={(emoji) => insert(emoji)} />
        <button
          type="submit"
          // Keeps the keyboard of a phone open.
          onPointerDown={(event) => event.preventDefault()}
          disabled={!text.trim()}
          aria-label="Send"
          className="bg-primary text-primary-foreground ml-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-opacity duration-150 disabled:cursor-default disabled:opacity-35"
        >
          <SendHorizontal className="size-4.5" aria-hidden />
        </button>
      </div>
    </form>
  );
}

const ROUND =
  "text-muted-foreground hover:text-foreground grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 disabled:cursor-default disabled:opacity-40";

function useMentions(groupId: string, myId: string, word: string | null) {
  const search = useDebounce(word ?? "", 200);
  const { data } = api.chat.getMembers.useQuery(
    { groupId, search: search || undefined, limit: SUGGESTED + 1 },
    { enabled: word !== null, placeholderData: keepPreviousData },
  );
  if (word === null) return [];
  const fits = (value: string) =>
    value.toLowerCase().includes(word.toLowerCase());
  return (data?.items ?? [])
    .map(({ user }) => user)
    .filter(
      ({ id, name, username }) => id !== myId && (fits(name) || fits(username)),
    )
    .slice(0, SUGGESTED);
}

/** Phones have them on their keyboard. */
function EmojiPicker({ onChoose }: { onChoose: (emoji: string) => void }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Add an emoji"
        className={cn(ROUND, "pointer-coarse:hidden")}
      >
        <Smile className="size-5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        className="grid w-auto grid-cols-8 gap-0.5 p-2"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onChoose(emoji);
              setOpen(false);
            }}
            className="hover:bg-track grid size-9 cursor-pointer place-items-center rounded-full text-lg"
          >
            {emoji}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
