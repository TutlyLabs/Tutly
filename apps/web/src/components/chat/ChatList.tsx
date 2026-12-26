"use client";

import { useState } from "react";
import Link from "next/link";
import { CircleAlert, Megaphone, Plus, Search } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { NOTICES, NOTICES_NAME } from "@/components/college-notices/words";
import { REPORTED_HREF } from "@/components/message-reports/words";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import type { Chat, ChatList as List, ChatPerson } from "./chats";
import { ChatFace } from "./ChatFace";
import { chatName, chatTime, lastWords } from "./chats";

const MAX_COUNT = 99;
/** A search is of use once the list is longer than a look. */
const SEARCH_FROM = 6;

export function ChatList({
  list,
  myId,
  activeId,
  onOpen,
  onWrite,
  onNew,
}: {
  list: List;
  myId: string;
  activeId: string | null;
  onOpen: (chatId: string) => void;
  /** Starts a chat with a mentor nobody has written to yet. */
  onWrite: (person: ChatPerson) => void;
  onNew: () => void;
}) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const fits = (name: string) => name.toLowerCase().includes(words);
  const chats = list.chats.filter((chat) => fits(chatName(chat)));
  const mentors = list.mentors.filter(({ name }) => fits(name));
  const notices = fits(NOTICES_NAME) ? list.notices : null;
  const [before, after] = aroundNotices(chats, notices?.last?.at);
  const toRow = (chat: Chat) => (
    <ChatRow
      key={chat.id}
      chat={chat}
      myId={myId}
      isActive={chat.id === activeId}
      onOpen={() => onOpen(chat.id)}
    />
  );
  return (
    <section
      aria-label="Chats"
      className="flex min-h-0 min-w-0 flex-col max-md:pb-4"
    >
      {list.chats.length >= SEARCH_FROM && (
        <label className="bg-soft text-muted-foreground focus-within:ring-ring mb-3 flex h-10.5 shrink-0 items-center gap-2.5 rounded-full px-4 focus-within:ring-2">
          <Search className="size-4.25 shrink-0" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            aria-label="Search your chats"
            className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none! max-md:text-base"
          />
        </label>
      )}
      {list.openReports > 0 && (
        <Link
          href={REPORTED_HREF}
          className="bg-soft hover:bg-track mb-3 flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-3 text-[0.90625rem] transition-colors duration-150"
        >
          <CircleAlert className="size-4.75 shrink-0" aria-hidden />
          <span className="flex-1 font-[550]">Reported messages</span>
          <span className="text-muted-foreground">{list.openReports} open</span>
        </Link>
      )}
      <ul className="min-h-0 flex-1 md:-mx-0.5 md:overflow-y-auto md:px-0.5 md:py-0.5">
        {before.map(toRow)}
        {notices && (
          <Item
            face={
              <RowMark className="size-11">
                <Megaphone aria-hidden />
              </RowMark>
            }
            name={NOTICES_NAME}
            text={notices.last?.title ?? "No notices yet"}
            time={notices.last?.at}
            unread={notices.unread}
            isActive={activeId === NOTICES}
            onOpen={() => onOpen(NOTICES)}
          />
        )}
        {after.map(toRow)}
        {mentors.map((mentor) => (
          <Item
            key={mentor.id}
            face={
              <PersonAvatar
                accountId={mentor.id}
                src={mentor.image}
                size={44}
              />
            }
            name={mentor.name}
            text="Write to your mentor"
            onOpen={() => onWrite(mentor)}
          />
        ))}
        {chats.length + mentors.length === 0 && !notices && (
          <li className="text-muted-foreground px-3 py-2">
            No chat with this name.
          </li>
        )}
      </ul>
      <Button
        variant="secondary"
        className="mt-3 w-full shrink-0"
        onClick={onNew}
      >
        <Plus aria-hidden />
        New message
      </Button>
    </section>
  );
}

/** The notices stand among the chats, by their latest one. */
function aroundNotices(chats: Chat[], at: Date | undefined) {
  const isOlder = ({ last }: Chat) => !at || !last || last.at < at;
  const place = at ? chats.findIndex(isOlder) : -1;
  return place < 0 ? [chats, []] : [chats.slice(0, place), chats.slice(place)];
}

function ChatRow({
  chat,
  myId,
  isActive,
  onOpen,
}: {
  chat: Chat;
  myId: string;
  isActive: boolean;
  onOpen: () => void;
}) {
  const { last, unread, person, kind } = chat;
  const isEmptyMentor = !last && kind === "DIRECT" && person?.role === "MENTOR";
  return (
    <Item
      face={<ChatFace chat={chat} />}
      name={chatName(chat)}
      text={isEmptyMentor ? "Write to your mentor" : lastWords(chat, myId)}
      time={last?.at}
      unread={unread}
      isActive={isActive}
      onOpen={onOpen}
    />
  );
}

function Item({
  face,
  name,
  text,
  time,
  unread = 0,
  isActive = false,
  onOpen,
}: {
  face: React.ReactNode;
  name: string;
  text: string;
  time?: Date;
  unread?: number;
  isActive?: boolean;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={isActive || undefined}
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 rounded-2xl py-2.75 text-left transition-colors duration-150 md:px-3 md:py-2.5",
          isActive ? "md:bg-soft" : "md:hover:bg-soft/60",
        )}
      >
        {face}
        <span className="min-w-0 flex-1 leading-[1.4]">
          <span
            className={cn(
              "text-item block truncate",
              unread > 0 ? "font-[650]" : "font-[550]",
            )}
          >
            {name}
          </span>
          <span className="flex min-h-5.25 items-center gap-2.5">
            <span className="text-muted-foreground text-small min-w-0 flex-1 truncate">
              {/* First, so that it is never cut off. */}
              {time && (
                <>
                  <time dateTime={time.toISOString()}>{chatTime(time)}</time>
                  <span className="mx-1.5" aria-hidden>
                    ·
                  </span>
                </>
              )}
              {text}
            </span>
            {unread > 0 && (
              <span className="bg-primary text-primary-foreground h-5 min-w-5 shrink-0 rounded-full px-1.5 text-center text-xs leading-5 font-[650]">
                {unread > MAX_COUNT ? `${MAX_COUNT}+` : unread}
                <span className="sr-only"> new</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

export function ChatListSkeleton() {
  return (
    <div aria-busy className="space-y-5 pt-2.5">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 md:px-3">
          <span className="bg-panel dark:bg-track size-11 shrink-0 rounded-full" />
          <span className="flex-1 space-y-2">
            <span className="bg-panel dark:bg-track block h-4 w-3/5 rounded-md" />
            <span className="bg-panel dark:bg-track block h-3.5 w-4/5 rounded-md" />
          </span>
        </div>
      ))}
    </div>
  );
}
