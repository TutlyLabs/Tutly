"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import { Megaphone, Plus, Search } from "lucide-react";

import { More } from "@/components/More";
import { peopleWords } from "@/components/chat/chats";
import {
  PANE_BUTTON,
  paneClass,
  PaneHeader,
  PaneSearch,
} from "@/components/chat/Pane";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { RowMark } from "@tutly/ui/row";

import { NoticeCard } from "./NoticeCard";
import { NOTICES_NAME } from "./words";

const AGAIN_MS = 60_000;

/** What the college writes, the newest on top. Nobody answers here. */
export function NoticesPane({
  canWrite,
  isPhone,
  onBack,
  onAsk,
}: {
  canWrite: boolean;
  isPhone: boolean;
  onBack: () => void;
  /** Opens a chat with somebody at the office. */
  onAsk: (userId: string) => void;
}) {
  const [words, setWords] = useState<string | null>(null);
  const query = useDebounce((words ?? "").trim(), 250);
  const { data, isError, refetch, hasNextPage, fetchNextPage } =
    api.collegeNotices.list.useInfiniteQuery(
      { query },
      {
        getNextPageParam: (page) => page.nextCursor,
        placeholderData: keepPreviousData,
        refetchInterval: AGAIN_MS,
        staleTime: 0,
      },
    );
  const [first] = data?.pages ?? [];
  const notices = data?.pages.flatMap(({ items }) => items) ?? [];
  useRead(query === "" ? notices[0]?.id : undefined);

  return (
    <section
      data-slot="panel"
      aria-label={NOTICES_NAME}
      className={paneClass(isPhone)}
    >
      <PaneHeader
        isPhone={isPhone}
        onBack={onBack}
        face={
          <RowMark className="bg-track">
            <Megaphone aria-hidden />
          </RowMark>
        }
        title={NOTICES_NAME}
        sub={first ? peopleWords(first.people) : null}
      >
        <button
          type="button"
          onClick={() => setWords((now) => (now === null ? "" : null))}
          aria-label="Search the notices"
          aria-pressed={words !== null}
          className={PANE_BUTTON}
        >
          <Search className="size-4.75" aria-hidden />
        </button>
      </PaneHeader>
      {words !== null && (
        <PaneSearch
          label="Search the notices"
          value={words}
          onChange={setWords}
          onClose={() => setWords(null)}
        />
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3.5 md:px-5.5 md:py-4.5">
        {isError && !data && <LoadError onRetry={() => void refetch()} />}
        {!data && !isError && <NoticesSkeleton />}
        {data && notices.length === 0 && (
          <p
            role="status"
            className="text-muted-foreground px-4 py-14 text-center text-balance"
          >
            {query
              ? "No notice with these words."
              : "No notices yet. What you write here reaches the whole college, or only the courses you choose."}
          </p>
        )}
        <ul className="grid gap-3">
          {notices.map((notice) => (
            <NoticeCard key={notice.id} notice={notice} />
          ))}
        </ul>
        {hasNextPage && (
          <More key={notices.length} onReach={() => void fetchNextPage()} />
        )}
      </div>
      <footer className="border-line max-md:bg-background text-small flex flex-wrap items-center justify-center gap-3 border-t px-4 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        {canWrite ? (
          <Button asChild className="max-md:w-full">
            <Link href="/community/notice">
              <Plus aria-hidden />
              New notice
            </Link>
          </Button>
        ) : (
          <>
            <p className="text-muted-foreground max-md:w-full max-md:text-center">
              Only the college writes here.
              {first?.office && " A question?"}
            </p>
            {first?.office && (
              <Button
                variant="secondary"
                size="sm"
                className="bg-track"
                onClick={() => first.office && onAsk(first.office.id)}
              >
                Ask the office
              </Button>
            )}
          </>
        )}
      </footer>
    </section>
  );
}

/** Tells the server, while they are really on the screen. */
function useRead(newest: string | undefined) {
  const utils = api.useUtils();
  const { mutate } = api.collegeNotices.markRead.useMutation({
    onSuccess: () => {
      void utils.chat.list.invalidate();
      void utils.chat.getUnreadCount.invalidate();
      void utils.notifications.unread.invalidate();
    },
    onError: () => undefined,
  });
  const told = useRef<string | null>(null);
  useEffect(() => {
    if (!newest) return;
    const read = () => {
      if (document.visibilityState !== "visible" || told.current === newest) {
        return;
      }
      told.current = newest;
      mutate();
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [newest, mutate]);
}

function NoticesSkeleton() {
  return (
    <div aria-busy className="grid gap-3">
      {["h-40", "h-28", "h-28"].map((height, index) => (
        <span
          key={index}
          className={`bg-background dark:bg-raised rounded-[1.125rem] ${height}`}
        />
      ))}
    </div>
  );
}
