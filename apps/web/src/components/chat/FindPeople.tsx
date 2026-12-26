"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Check, Search } from "lucide-react";

import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import { ROLE_NAMES } from "./chats";

export type FoundPerson = RouterOutputs["chat"]["searchUsers"][number];

/** People of the own college, by name or username. */
export function FindPeople({
  chosen,
  notIn,
  isBusy,
  onChoose,
}: {
  /** Set to choose several, with a tick. */
  chosen?: readonly FoundPerson[];
  /** Leaves out who is in this group already. */
  notIn?: string;
  isBusy?: boolean;
  onChoose: (person: FoundPerson) => void;
}) {
  const [text, setText] = useState("");
  const typed = useDebounce(text.trim(), 250);
  // A single letter finds nothing on the server.
  const query = typed.length === 1 ? "" : typed;
  const { data, isError, refetch } = api.chat.searchUsers.useQuery(
    { query, excludeGroupId: notIn },
    { staleTime: 60_000, placeholderData: keepPreviousData },
  );
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <label className="bg-soft dark:bg-track text-muted-foreground focus-within:ring-ring flex h-10.5 shrink-0 items-center gap-2.5 rounded-full px-4 focus-within:ring-2">
        <Search className="size-4.25 shrink-0" aria-hidden />
        <input
          autoFocus
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Name or username"
          aria-label="Find people"
          className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none! max-md:text-base"
        />
      </label>
      {isError && <LoadError onRetry={() => void refetch()} />}
      <ul className="-mx-2 h-76 overflow-y-auto" aria-busy={!data}>
        {data?.length === 0 && (
          <li className="text-muted-foreground px-2 py-6 text-center">
            Nobody found.
          </li>
        )}
        {data?.map((person) => {
          const isChosen = chosen?.some(({ id }) => id === person.id);
          return (
            <li key={person.id}>
              <button
                type="button"
                disabled={isBusy}
                aria-pressed={isChosen}
                onClick={() => onChoose(person)}
                className="hover:bg-soft dark:hover:bg-track flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors duration-150"
              >
                <PersonAvatar
                  accountId={person.id}
                  src={person.image}
                  size={40}
                />
                <span className="min-w-0 flex-1">
                  <span className="text-item block truncate">
                    {person.name}
                  </span>
                  <span className="text-muted-foreground text-small block truncate">
                    {ROLE_NAMES[person.role] ?? person.username}
                  </span>
                </span>
                {chosen && (
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full",
                      isChosen
                        ? "bg-primary text-primary-foreground"
                        : "ring-line dark:ring-muted-foreground/40 ring-[1.5px] ring-inset",
                    )}
                  >
                    {isChosen && <Check className="size-3.5" />}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
