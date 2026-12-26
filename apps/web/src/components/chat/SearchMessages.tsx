"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import { chatTime } from "./chats";
import { PaneSearch } from "./Pane";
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
      <PaneSearch
        label="Search this chat"
        value={text}
        onChange={setText}
        onClose={onClose}
      />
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
