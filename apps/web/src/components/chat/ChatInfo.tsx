"use client";

import { useState } from "react";
import Link from "next/link";

import { More } from "@/components/More";
import { profilePath, profileTarget } from "@/lib/profile-path";
import type { RouterOutputs } from "@/trpc/react";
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
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { SectionAction } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import type { Chat } from "./chats";
import type { FoundPerson } from "./FindPeople";
import { chatName, peopleWords, ROLE_NAMES } from "./chats";
import { FindPeople } from "./FindPeople";

type Member = RouterOutputs["chat"]["getMembers"]["items"][number];
type Step =
  | { kind: "people" }
  | { kind: "add" }
  | { kind: "remove"; member: Member }
  | { kind: "leave" };

const PAGE = 50;
const MAX_NAME = 100;

export function ChatInfo({
  chat,
  myId,
  isOpen,
  onClose,
  onLeft,
}: {
  chat: Chat;
  myId: string;
  isOpen: boolean;
  onClose: () => void;
  onLeft: () => void;
}) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Info
          {...{ chat, myId }}
          onLeft={() => {
            onClose();
            onLeft();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function Info({
  chat,
  myId,
  onLeft,
}: {
  chat: Chat;
  myId: string;
  onLeft: () => void;
}) {
  const [step, setStep] = useState<Step>({ kind: "people" });
  const utils = api.useUtils();
  const groupId = chat.id;
  const back = () => setStep({ kind: "people" });
  const changed = (words: string) => () => {
    toast.done(words);
    void utils.chat.getMembers.invalidate({ groupId });
    void utils.chat.searchUsers.invalidate();
    void utils.chat.list.invalidate();
    back();
  };
  const add = api.chat.addMembers.useMutation({
    onSuccess: ({ added }) => changed(`${peopleWords(added)} added`)(),
    onError: (error) => toast.failed("add them", error),
  });
  const remove = api.chat.removeMember.useMutation({
    onSuccess: changed("Taken out of the group"),
    onError: (error) => toast.failed("take them out", error),
  });
  const leave = api.chat.leaveGroup.useMutation({
    onSuccess: () => {
      toast.done("You left the group");
      void utils.chat.list.invalidate();
      onLeft();
    },
    onError: (error) => toast.failed("leave the group", error),
  });

  if (step.kind === "add") {
    return (
      <AddPeople
        groupId={groupId}
        isBusy={add.isPending}
        onBack={back}
        onAdd={(people) =>
          add.mutate({ groupId, userIds: people.map(({ id }) => id) })
        }
      />
    );
  }
  if (step.kind === "remove") {
    const { user } = step.member;
    return (
      <Ask
        title={`Take ${user.name} out?`}
        words="They no longer see this group."
        action="Take out"
        isBusy={remove.isPending}
        onBack={back}
        onSure={() => remove.mutate({ groupId, targetUserId: user.id })}
      />
    );
  }
  if (step.kind === "leave") {
    return (
      <Ask
        title={`Leave ${chatName(chat)}?`}
        words="Somebody in the group has to add you again."
        action="Leave"
        isBusy={leave.isPending}
        onBack={back}
        onSure={() => leave.mutate({ groupId })}
      />
    );
  }

  const { isAdmin, kind } = chat;
  const isOwn = kind === "CUSTOM";
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-9">{chatName(chat)}</DialogTitle>
        <DialogDescription>{peopleWords(chat.people)}</DialogDescription>
      </DialogHeader>
      {isAdmin && isOwn && <Name chat={chat} />}
      {isAdmin && <WhoWrites chat={chat} />}
      <People
        {...{ chat, myId }}
        onAdd={isAdmin ? () => setStep({ kind: "add" }) : undefined}
        onRemove={
          isAdmin && isOwn
            ? (member) => setStep({ kind: "remove", member })
            : undefined
        }
      />
      {isOwn && (
        <Button
          variant="ghost"
          className="text-danger justify-self-start"
          onClick={() => setStep({ kind: "leave" })}
        >
          Leave the group
        </Button>
      )}
    </>
  );
}

function Name({ chat: { id: groupId, name } }: { chat: Chat }) {
  const utils = api.useUtils();
  const [text, setText] = useState(name);
  const save = api.chat.updateGroup.useMutation({
    onSuccess: () => {
      toast.saved("name");
      void utils.chat.list.invalidate();
    },
    onError: (error) => toast.failed("save the name", error),
  });
  const isChanged = text.trim() !== "" && text.trim() !== name;
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (isChanged) save.mutate({ groupId, name: text.trim() });
      }}
    >
      <Input
        value={text}
        maxLength={MAX_NAME}
        onChange={(event) => setText(event.target.value)}
        aria-label="Name of the group"
      />
      {isChanged && (
        <Button type="submit" disabled={save.isPending}>
          Save
        </Button>
      )}
    </form>
  );
}

function WhoWrites({ chat: { id: groupId, kind } }: { chat: Chat }) {
  const utils = api.useUtils();
  const { data } = api.chat.getGroupInfo.useQuery({ groupId, compact: true });
  const save = api.chat.updatePostingPolicy.useMutation({
    onError: () => toast.failed("save it"),
    onSettled: () => {
      void utils.chat.getGroupInfo.invalidate({ groupId });
      void utils.chat.list.invalidate();
    },
  });
  if (!data) return <div className="h-12" aria-busy />;
  const policy = save.isPending
    ? save.variables.postingPolicy
    : data.postingPolicy;
  return (
    <label className="flex cursor-pointer items-center gap-4">
      <span className="flex-1">
        <span className="text-item block">Everybody can write</span>
        <span className="text-muted-foreground text-small block">
          {kind === "CUSTOM"
            ? "Off: only who runs the group"
            : "Off: only teachers and mentors"}
        </span>
      </span>
      <Switch
        checked={policy === "EVERYONE"}
        disabled={save.isPending}
        onCheckedChange={(all) =>
          save.mutate({
            groupId,
            postingPolicy: all ? "EVERYONE" : "ADMINS_ONLY",
          })
        }
      />
    </label>
  );
}

function People({
  chat,
  myId,
  onAdd,
  onRemove,
}: {
  chat: Chat;
  myId: string;
  onAdd?: () => void;
  onRemove?: (member: Member) => void;
}) {
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } =
    api.chat.getMembers.useInfiniteQuery(
      { groupId: chat.id, limit: PAGE },
      { getNextPageParam: (page) => page.nextCursor },
    );
  const members = data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">People</h3>
        {onAdd && <SectionAction onClick={onAdd}>Add people</SectionAction>}
      </div>
      <ul
        className="-mx-2 mt-1.5 h-72 overflow-y-auto"
        aria-busy={data === undefined}
      >
        {members.map((member) => {
          const { user } = member;
          return (
            <li
              key={member.id}
              className="flex items-center gap-3 rounded-xl px-2 py-1.75"
            >
              <PersonAvatar accountId={user.id} src={user.image} size={36} />
              <div className="min-w-0 flex-1">
                <Link
                  href={profilePath(user.username)}
                  target={profileTarget}
                  className="block truncate font-[550] underline-offset-3 hover:underline"
                >
                  {user.name}
                </Link>
                <p className="text-muted-foreground truncate text-[0.84375rem]">
                  {user.id === myId
                    ? "You"
                    : (ROLE_NAMES[user.role] ?? "Student")}
                </p>
              </div>
              {onRemove && user.id !== myId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(member)}
                  aria-label={`Take ${user.name} out`}
                >
                  Take out
                </Button>
              )}
            </li>
          );
        })}
        {hasNextPage && (
          <li>
            <More
              key={members.length}
              onReach={() => !isFetchingNextPage && void fetchNextPage()}
            />
          </li>
        )}
      </ul>
    </section>
  );
}

function AddPeople({
  groupId,
  isBusy,
  onBack,
  onAdd,
}: {
  groupId: string;
  isBusy: boolean;
  onBack: () => void;
  onAdd: (people: FoundPerson[]) => void;
}) {
  const [chosen, setChosen] = useState<FoundPerson[]>([]);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add people</DialogTitle>
        <DialogDescription className="sr-only">
          Choose who comes into the group.
        </DialogDescription>
      </DialogHeader>
      <FindPeople
        chosen={chosen}
        notIn={groupId}
        onChoose={(person) =>
          setChosen((now) =>
            now.some(({ id }) => id === person.id)
              ? now.filter(({ id }) => id !== person.id)
              : [...now, person],
          )
        }
      />
      <DialogFooter>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button
          disabled={chosen.length === 0 || isBusy}
          onClick={() => onAdd(chosen)}
        >
          Add {chosen.length > 0 && peopleWords(chosen.length)}
        </Button>
      </DialogFooter>
    </>
  );
}

function Ask({
  title,
  words,
  action,
  isBusy,
  onBack,
  onSure,
}: {
  title: string;
  words: string;
  action: string;
  isBusy: boolean;
  onBack: () => void;
  onSure: () => void;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-9">{title}</DialogTitle>
        <DialogDescription>{words}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button variant="destructive" disabled={isBusy} onClick={onSure}>
          {action}
        </Button>
      </DialogFooter>
    </>
  );
}
