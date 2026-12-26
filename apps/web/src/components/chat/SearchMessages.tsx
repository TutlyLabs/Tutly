"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Search, X } from "lucide-react";

import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import { chatTime } from "./chats";
import { plainText } from "./text";

const SHORTEST = 2;

/** Takes the place of the messages. Choosing one leads to it. */
export function SearchMessages({
  groupId,
  onChoose,
  onClose,
}: {
  groupId: string;
  onChoose: (messageId: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const query = useDebounce(text.trim(), 250);
  const isOn = query.length >= SHORTEST;
  const { data, isError, refetch } = api.chat.search.useQuery(
    { groupId, query },
    { enabled: isOn, placeholderData: keepPreviousData },
  );
  return (
    <>
      <label className="border-line flex items-center gap-3 border-b px-4.5 py-2">
        <Search
          className="text-muted-foreground size-4.25 shrink-0"
          aria-hidden
        />
        <input
          autoFocus
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && onClose()}
          placeholder="Search this chat"
          aria-label="Search this chat"
          className="placeholder:text-muted-foreground h-9 min-w-0 flex-1 bg-transparent outline-none! [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the search"
          className="text-muted-foreground hover:text-foreground grid size-9 cursor-pointer place-items-center rounded-full"
        >
          <X className="size-4.5" aria-hidden />
        </button>
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto px-4.5 py-2">
        {isOn && isError && (
          <LoadError onRetry={() => void refetch()} className="my-3" />
        )}
        {isOn && data?.length === 0 && (
          <p role="status" className="text-muted-foreground py-6 text-center">
            Nothing found.
          </p>
        )}
        <ul className="divide-line divide-y">
          {isOn &&
            data?.map(({ id, content, createdAt, sender }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onChoose(id)}
                  className="flex w-full cursor-pointer gap-3 py-3 text-left"
                >
                  <PersonAvatar
                    accountId={sender.id}
                    src={sender.image}
                    size={36}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex gap-2.5 text-sm">
                      <b className="min-w-0 flex-1 truncate font-semibold">
                        {sender.name}
                      </b>
                      <time
                        dateTime={createdAt.toISOString()}
                        className="text-muted-foreground shrink-0 text-[0.78125rem]"
                      >
                        {chatTime(createdAt)}
                      </time>
                    </span>
                    <span className="line-clamp-2 break-words">
                      {plainText(content)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
        </ul>
      </div>
    </>
  );
}
