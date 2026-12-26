"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ChevronLeft,
  EllipsisVertical,
  Pin,
  Search,
} from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { More } from "@/components/More";
import type { SessionUser } from "@/lib/auth";
import { useVisibleArea } from "@/hooks/use-visible-area";
import { profilePath, profileTarget } from "@/lib/profile-path";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import type { Chat, Entry, Message } from "./chats";
import type { ComposerHandle } from "./Composer";
import type { Unsent } from "./use-messages";
import { Bubble, bubbleClass, Content } from "./Bubble";
import { ChatFace } from "./ChatFace";
import { ChatInfo } from "./ChatInfo";
import {
  arrange,
  chatName,
  eventWords,
  peopleWords,
  ROLE_NAMES,
} from "./chats";
import { Composer } from "./Composer";
import { SearchMessages } from "./SearchMessages";
import { StartOfChat } from "./StartOfChat";
import { plainText } from "./text";
import { useMessages } from "./use-messages";

/** With more than these, a chat needs no introduction any more. */
const FEW = 5;
const MARKED_MS = 1_600;
const MAX_PAGES_TO_JUMP = 25;

export function Conversation({
  chat,
  user,
  isPhone,
  onBack,
}: {
  chat: Chat;
  user: SessionUser;
  isPhone: boolean;
  onBack: () => void;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const [isSearching, setSearching] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const composer = useRef<ComposerHandle>(null);
  const pane = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useVisibleArea(pane, isPhone);

  const all = useMessages(chat, user);
  const { messages, unsent, hasOlder, loadOlder } = all;
  const { marked, jump } = useJump(body, hasOlder, loadOlder);
  const jumpTo = (messageId: string) => {
    setSearching(false);
    void jump(messageId);
  };

  const sent = () => {
    setReplyTo(null);
    body.current?.scrollTo({ top: 0 });
  };
  const addFiles = (files: Iterable<File>) => {
    void all.sendFiles(files, replyTo);
    sent();
  };
  const drop = useDrop(chat.canPost && !isSearching, addFiles);

  const written = messages.filter(({ type }) => type !== "ACTIVITY").length;
  const isQuiet = !hasOlder && written <= FEW && !all.isLoading;
  const isDirect = chat.kind === "DIRECT";
  const name = chatName(chat);
  const entries = arrange(messages, user.id, all.newFrom);

  return (
    <section
      ref={pane}
      data-slot="panel"
      aria-label={name}
      {...drop.target}
      className={cn(
        "bg-panel relative flex min-h-0 min-w-0 flex-col overflow-hidden",
        isPhone ? "fixed inset-0 z-50" : "rounded-panel",
      )}
    >
      <header className="border-line max-md:bg-background flex items-center gap-3 border-b py-3 pr-2.5 pl-1.5 max-md:pt-[max(0.75rem,env(safe-area-inset-top))] md:py-3.5 md:pl-4.5">
        {isPhone && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to the chats"
            className="-mr-2 grid size-10 shrink-0 cursor-pointer place-items-center"
          >
            <ChevronLeft className="size-6" aria-hidden />
          </button>
        )}
        <ChatFace chat={chat} size={40} />
        <div className="min-w-0 flex-1 leading-[1.3]">
          <h1 className="truncate text-[1.03125rem] font-semibold tracking-[-0.015em]">
            {isDirect && chat.person ? (
              <Link
                href={profilePath(chat.person.username)}
                target={profileTarget}
                className="underline-offset-4 hover:underline"
              >
                {name}
              </Link>
            ) : (
              name
            )}
          </h1>
          <p className="text-muted-foreground truncate text-[0.84375rem]">
            {isDirect
              ? (ROLE_NAMES[chat.person?.role ?? ""] ?? "Student")
              : peopleWords(chat.people)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSearching((is) => !is)}
          aria-label="Search this chat"
          aria-pressed={isSearching}
          className={ROUND}
        >
          <Search className="size-4.75" aria-hidden />
        </button>
        {!isDirect && (
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            aria-label="About this group"
            className={ROUND}
          >
            <EllipsisVertical className="size-4.75" aria-hidden />
          </button>
        )}
      </header>

      {isSearching ? (
        <SearchMessages
          groupId={chat.id}
          onChoose={jumpTo}
          onClose={() => setSearching(false)}
        />
      ) : (
        <>
          <Pinned groupId={chat.id} onJump={jumpTo} />
          <Scroller boxRef={body}>
            <div
              className={cn(
                "flex grow flex-col gap-3.5 px-3.5 py-3.5 md:px-5.5 md:py-4.5",
                !isQuiet && "justify-end",
              )}
            >
              {all.isError && <LoadError onRetry={all.retry} />}
              {all.isLoading && <MessagesSkeleton />}
              {hasOlder && (
                <More key={messages.length} onReach={() => void loadOlder()} />
              )}
              {isQuiet && !all.isError && (
                <StartOfChat
                  chat={chat}
                  isStudent={user.role === "STUDENT"}
                  onStart={(words) => composer.current?.start(words)}
                />
              )}
              {entries.map((entry) => (
                <Fragment key={entry.key}>
                  <EntryView
                    {...{ entry, chat, user, marked }}
                    onReply={(message) => {
                      setReplyTo(message);
                      // The menu gives the focus back first.
                      setTimeout(() => composer.current?.focus(), 50);
                    }}
                    onJump={jumpTo}
                    onChanged={all.refresh}
                  />
                </Fragment>
              ))}
              {unsent.map((item) => (
                <UnsentMessage
                  key={item.key}
                  item={item}
                  onRetry={() => all.sendAgain(item)}
                  onDrop={() => all.drop(item)}
                />
              ))}
            </div>
          </Scroller>
          {chat.canPost ? (
            <Composer
              ref={composer}
              groupId={chat.id}
              myId={user.id}
              to={
                isDirect
                  ? name
                  : chat.kind === "COURSE"
                    ? peopleWords(chat.people)
                    : "the group"
              }
              replyTo={replyTo}
              onNoReply={() => setReplyTo(null)}
              onSend={(message) => {
                all.send(message);
                sent();
              }}
              onFiles={addFiles}
            />
          ) : (
            <p className="text-muted-foreground border-line text-small border-t px-4 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-center">
              Only teachers write in this group.
            </p>
          )}
        </>
      )}
      {drop.isOver && (
        <p className="bg-panel/90 ring-foreground rounded-panel pointer-events-none absolute inset-0 z-10 grid place-items-center text-lg font-semibold ring-2 ring-inset">
          Drop it here to send it
        </p>
      )}
      <ChatInfo
        chat={chat}
        myId={user.id}
        isOpen={showInfo}
        onClose={() => setShowInfo(false)}
        onLeft={onBack}
      />
    </section>
  );
}

const ROUND =
  "hover:bg-track grid size-9.5 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150";

/** Turned around, so it starts at the end and stays there without a script. */
function Scroller({
  boxRef,
  children,
}: {
  boxRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const [isUp, setUp] = useState(false);
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={boxRef}
        role="log"
        aria-label="Messages"
        tabIndex={0}
        onScroll={({ currentTarget: { scrollTop, clientHeight } }) =>
          setUp(-scrollTop > clientHeight / 2)
        }
        className="flex h-full flex-col-reverse overflow-y-auto overscroll-contain outline-none!"
      >
        {children}
      </div>
      {isUp && (
        <button
          type="button"
          onClick={() =>
            boxRef.current?.scrollTo({ top: 0, behavior: "smooth" })
          }
          aria-label="To the newest message"
          className="bg-background dark:bg-raised shadow-float absolute right-4 bottom-3 grid size-10 cursor-pointer place-items-center rounded-full"
        >
          <ArrowDown className="size-4.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Files that are pulled into the chat from somewhere else. */
function useDrop(isOn: boolean, onFiles: (files: File[]) => void) {
  const [isOver, setOver] = useState(false);
  const hasFiles = ({ dataTransfer }: React.DragEvent) =>
    isOn && dataTransfer.types.includes("Files");
  return {
    isOver,
    target: {
      onDragOver: (event: React.DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(true);
      },
      onDragLeave: ({ currentTarget, relatedTarget }: React.DragEvent) => {
        if (!currentTarget.contains(relatedTarget as Node | null)) {
          setOver(false);
        }
      },
      onDrop: (event: React.DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(false);
        onFiles([...event.dataTransfer.files]);
      },
    },
  };
}

/** Goes to a message, and loads older ones until it is there. */
function useJump(
  body: React.RefObject<HTMLDivElement | null>,
  hasOlder: boolean,
  loadOlder: () => Promise<void>,
) {
  const [marked, setMarked] = useState<string | null>(null);
  const older = useRef({ hasOlder, loadOlder });
  useEffect(() => {
    older.current = { hasOlder, loadOlder };
  });
  useEffect(() => {
    if (!marked) return;
    const timer = setTimeout(() => setMarked(null), MARKED_MS);
    return () => clearTimeout(timer);
  }, [marked]);

  const jump = async (messageId: string) => {
    const nextFrame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    for (let page = 0; page < MAX_PAGES_TO_JUMP; page++) {
      await nextFrame();
      await nextFrame();
      const found = body.current?.querySelector(
        `[data-message="${CSS.escape(messageId)}"]`,
      );
      if (found) {
        found.scrollIntoView({ block: "center" });
        setMarked(messageId);
        return;
      }
      if (!older.current.hasOlder) return;
      await older.current.loadOlder();
    }
  };
  return { marked, jump };
}

function Pinned({
  groupId,
  onJump,
}: {
  groupId: string;
  onJump: (messageId: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const { data = [] } = api.chat.getPinnedMessages.useQuery(
    { groupId },
    { staleTime: 30_000 },
  );
  const pinned = data[index % Math.max(1, data.length)];
  if (!pinned) return null;
  return (
    <button
      type="button"
      onClick={() => {
        onJump(pinned.id);
        setIndex((now) => now + 1);
      }}
      className="border-line max-md:bg-background text-muted-foreground flex w-full cursor-pointer items-center gap-2.5 border-b px-3.5 py-2.5 text-left text-sm md:px-5"
    >
      <Pin className="size-4 shrink-0" aria-label="Pinned" />
      <span className="min-w-0 flex-1 truncate">
        <b className="text-foreground font-[550]">{pinned.sender.name}</b>{" "}
        {pinned.type === "TEXT" ? plainText(pinned.content) : "File"}
      </span>
      {data.length > 1 && (
        <span className="shrink-0 text-[0.8125rem]">
          {(index % data.length) + 1} of {data.length}
        </span>
      )}
    </button>
  );
}

function EntryView({
  entry,
  chat,
  user,
  marked,
  ...actions
}: {
  entry: Entry;
  chat: Chat;
  user: SessionUser;
  marked: string | null;
  onReply: (message: Message) => void;
  onJump: (messageId: string) => void;
  onChanged: () => Promise<void>;
}) {
  if (entry.kind === "day") {
    return (
      <p className="text-muted-foreground text-center text-[0.8125rem]">
        {capital(dayName(entry.at))}
      </p>
    );
  }
  if (entry.kind === "new") {
    return (
      <p className="before:bg-line after:bg-line flex items-center gap-3 text-[0.8125rem] font-semibold before:h-px before:flex-1 after:h-px after:flex-1">
        New
      </p>
    );
  }
  if (entry.kind === "event") return <Event message={entry.message} />;

  const { by, isMine, messages } = entry;
  const bubbles = messages.map((message) => (
    <Bubble
      key={message.id}
      {...{ message, isMine, ...actions }}
      myId={user.id}
      isAdmin={chat.isAdmin}
      canPost={chat.canPost}
      isMarked={message.id === marked}
    />
  ));
  const [first] = messages;
  const last = messages[messages.length - 1];
  if (isMine) {
    return (
      <div className="flex max-w-[94%] flex-col items-end gap-1 self-end md:max-w-[82%]">
        {bubbles}
        {last && <Time at={last.createdAt} />}
      </div>
    );
  }
  const role = ROLE_NAMES[by.role];
  const isPair = chat.kind === "DIRECT";
  return (
    <div className="flex max-w-[94%] gap-2.25 md:max-w-[82%] md:gap-3">
      {!isPair && <PersonAvatar accountId={by.id} src={by.image} size={36} />}
      <div className="flex min-w-0 flex-col gap-1">
        {!isPair && (
          <p className="flex items-center gap-2 text-sm">
            <Link
              href={profilePath(by.username)}
              target={profileTarget}
              className="truncate font-semibold underline-offset-3 hover:underline"
            >
              {by.name}
            </Link>
            {role && (
              <span className="bg-track rounded-md px-1.75 text-xs leading-5 font-medium">
                {role}
              </span>
            )}
            {first && <Time at={first.createdAt} />}
          </p>
        )}
        {bubbles}
        {isPair && last && <Time at={last.createdAt} />}
      </div>
    </div>
  );
}

const Time = ({ at }: { at: Date }) => (
  <time
    dateTime={at.toISOString()}
    className="text-muted-foreground shrink-0 text-[0.78125rem]"
  >
    {timeOfDay(at)}
  </time>
);

function Event({ message: { id, content, metadata } }: { message: Message }) {
  const facts =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? metadata
      : {};
  const { event, classId, courseId, attachmentId } = facts;
  const href =
    event === "CLASS_CREATED" &&
    typeof classId === "string" &&
    typeof courseId === "string"
      ? classHref(courseId, classId)
      : event === "ASSIGNMENT_CREATED" && typeof attachmentId === "string"
        ? `/assignments/detail?id=${attachmentId}`
        : null;
  return (
    <p
      data-message={id}
      className="text-muted-foreground text-center text-[0.84375rem] text-balance"
    >
      {href ? (
        <Link
          href={href}
          className="hover:text-foreground font-medium underline underline-offset-3"
        >
          {eventWords(content)}
        </Link>
      ) : (
        eventWords(content)
      )}
    </p>
  );
}

function UnsentMessage({
  item,
  onRetry,
  onDrop,
}: {
  item: Unsent;
  onRetry: () => void;
  onDrop: () => void;
}) {
  const { type, content, fileName = "File", hasFailed } = item;
  return (
    <div className="flex max-w-[94%] flex-col items-end gap-1 self-end md:max-w-[82%]">
      <div className={cn(bubbleClass(true), !hasFailed && "opacity-60")}>
        <Content {...{ type, content, fileName }} />
      </div>
      {hasFailed && (
        <p role="alert" className="text-danger flex gap-3 text-[0.8125rem]">
          Not sent.
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer font-semibold"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={onDrop}
            className="text-muted-foreground cursor-pointer font-medium"
          >
            Delete
          </button>
        </p>
      )}
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div aria-busy className="space-y-5">
      {["w-3/5", "w-2/5", "w-1/2"].map((width) => (
        <div key={width} className="flex gap-3">
          <span className="bg-track size-9 shrink-0 rounded-full" />
          <span className={cn("bg-track h-14 rounded-2xl", width)} />
        </div>
      ))}
    </div>
  );
}
