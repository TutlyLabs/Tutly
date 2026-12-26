"use client";

import { useState } from "react";
import { ChevronRight, Users } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { RowMark } from "@tutly/ui/row";
import { toast } from "@tutly/ui/toast";

import type { FoundPerson } from "./FindPeople";
import { peopleWords } from "./chats";
import { FindPeople } from "./FindPeople";

const MAX_NAME = 100;

export function NewMessage({
  isOpen,
  onClose,
  onOpenChat,
}: {
  isOpen: boolean;
  onClose: () => void;
  onOpenChat: (chatId: string) => Promise<void>;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Choose
          onDone={async (chatId) => {
            await onOpenChat(chatId);
            onClose();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function Choose({ onDone }: { onDone: (chatId: string) => Promise<void> }) {
  const [group, setGroup] = useState<FoundPerson[] | null>(null);
  const [name, setName] = useState("");
  const direct = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => onDone(groupId),
    onError: () => toast.failed("open the chat"),
  });
  const create = api.chat.createGroup.useMutation({
    onSuccess: ({ id }) => onDone(id),
    onError: (error) => toast.failed("start the group", error),
  });

  if (group === null) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription className="sr-only">
            Choose somebody, or start a group.
          </DialogDescription>
        </DialogHeader>
        <div>
          <FindPeople
            isBusy={direct.isPending}
            onChoose={({ id }) => direct.mutate({ targetUserId: id })}
          />
          <button
            type="button"
            onClick={() => setGroup([])}
            className="border-line mt-2 flex w-full cursor-pointer items-center gap-3 border-t pt-3 text-left"
          >
            <RowMark className="dark:bg-track">
              <Users aria-hidden />
            </RowMark>
            <span className="text-item flex-1">Start a group</span>
            <ChevronRight
              className="text-muted-foreground size-4.5"
              aria-hidden
            />
          </button>
        </div>
      </>
    );
  }

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim() || group.length === 0 || create.isPending) return;
        create.mutate({
          name: name.trim(),
          memberUserIds: group.map(({ id }) => id),
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>New group</DialogTitle>
        <DialogDescription>
          {group.length === 0
            ? "Choose who is in it."
            : `${peopleWords(group.length)} and you.`}
        </DialogDescription>
      </DialogHeader>
      <Input
        value={name}
        maxLength={MAX_NAME}
        onChange={(event) => setName(event.target.value)}
        placeholder="Name of the group"
        aria-label="Name of the group"
      />
      <FindPeople
        chosen={group}
        onChoose={(person) =>
          setGroup((now) =>
            now?.some(({ id }) => id === person.id)
              ? now.filter(({ id }) => id !== person.id)
              : [...(now ?? []), person],
          )
        }
      />
      <DialogFooter>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setGroup(null)}
        >
          Back
        </Button>
        <Button
          type="submit"
          disabled={!name.trim() || group.length === 0 || create.isPending}
        >
          Start the group
        </Button>
      </DialogFooter>
    </form>
  );
}
