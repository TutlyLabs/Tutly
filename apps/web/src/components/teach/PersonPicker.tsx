"use client";

import { useMemo, useState } from "react";

import { PersonAvatar } from "@tutly/ui/person-avatar";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@tutly/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";

export interface Person {
  username: string;
  name: string;
  id?: string;
  image?: string | null;
}

const MOST = 30;

/** Finds one person by name or roll number. */
export function PersonPicker({
  people,
  onPick,
  onNobody,
  children,
}: {
  people: readonly Person[];
  onPick: (username: string) => void;
  /** Adds a last choice, for a name that is not in the course. */
  onNobody?: () => void;
  /** The button that opens it. */
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const found = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return people
      .filter(({ username, name }) => {
        const all = `${name} ${username}`.toLowerCase();
        return words.every((word) => all.includes(word));
      })
      .slice(0, MOST);
  }, [people, text]);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={text}
            onValueChange={setText}
            placeholder="Name or roll number"
          />
          <CommandList>
            {found.length === 0 && (
              <p className="text-muted-foreground text-small px-3 py-4">
                Nobody in this course has that name.
              </p>
            )}
            {isOpen &&
              found.map(({ username, name, id, image }) => (
                <CommandItem
                  key={username}
                  value={username}
                  onSelect={() => {
                    onPick(username);
                    setIsOpen(false);
                    setText("");
                  }}
                >
                  <PersonAvatar
                    accountId={id ?? username}
                    src={image}
                    size={32}
                  />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate font-medium">{name}</span>
                    <span className="text-muted-foreground text-[0.8125rem]">
                      {username}
                    </span>
                  </span>
                </CommandItem>
              ))}
            {isOpen && onNobody && (
              <CommandItem
                value="nobody"
                className="text-muted-foreground"
                onSelect={() => {
                  onNobody();
                  setIsOpen(false);
                }}
              >
                Nobody of them, leave out
              </CommandItem>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
