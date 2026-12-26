"use client";

import Link from "next/link";

import { More } from "@/components/More";
import { ROLE_NAMES } from "@/components/chat/chats";
import { profilePath, profileTarget } from "@/lib/profile-path";
import { api } from "@/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";

import type { Notice } from "./words";

const count = (value: number) => value.toLocaleString("en-IN");

/** Who has not opened a notice yet. For staff only. */
export function NotYet({
  notice,
  onClose,
}: {
  notice: Notice | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={notice !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {notice && <Missing notice={notice} />}
      </DialogContent>
    </Dialog>
  );
}

function Missing({ notice: { id, title } }: { notice: Notice }) {
  const { data, isError, refetch, hasNextPage, fetchNextPage } =
    api.collegeNotices.notYet.useInfiniteQuery(
      { id },
      { getNextPageParam: (page) => page.nextCursor, staleTime: 0 },
    );
  const [first] = data?.pages ?? [];
  const people = data?.pages.flatMap(({ items }) => items) ?? [];
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-9">{title}</DialogTitle>
        <DialogDescription>
          {!first
            ? "Who has not read it yet."
            : first.missing === 0
              ? `Everybody has read it, all ${count(first.all)}.`
              : `${count(first.missing)} of ${count(first.all)} have not read it yet.`}
        </DialogDescription>
      </DialogHeader>
      {isError && !data && <LoadError onRetry={() => void refetch()} />}
      {(first?.missing !== 0 || !first) && !isError && (
        <ul className="-mx-2 h-76 overflow-y-auto" aria-busy={!data}>
          {people.map(({ id: userId, name, username, image, role }) => (
            <li key={userId}>
              <Link
                href={profilePath(username)}
                target={profileTarget}
                className="hover:bg-soft dark:hover:bg-track flex items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-150"
              >
                <PersonAvatar accountId={userId} src={image} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="text-item block truncate">{name}</span>
                  <span className="text-muted-foreground text-small block truncate">
                    {ROLE_NAMES[role] ?? username}
                  </span>
                </span>
              </Link>
            </li>
          ))}
          {hasNextPage && (
            <li>
              <More key={people.length} onReach={() => void fetchNextPage()} />
            </li>
          )}
        </ul>
      )}
    </>
  );
}
