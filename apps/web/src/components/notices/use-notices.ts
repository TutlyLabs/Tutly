"use client";

import { useCallback, useEffect, useRef } from "react";

import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";

/** On the screen for this long counts as seen. */
const SEEN_AFTER_MS = 1_000;
/** What was seen is sent together, not one by one. */
const SEND_AFTER_MS = 800;

export function useUnread() {
  // Once a minute, and not at all while the page is in the background.
  const { data } = api.notifications.unread.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  return data?.count ?? 0;
}

/** The feed, page by page. What was seen keeps its dot until this closes. */
export function useNotices(unreadOnly = false) {
  const utils = api.useUtils();
  const input = { unreadOnly };
  const feed = api.notifications.feed.useInfiniteQuery(input, {
    getNextPageParam: (page) => page.next,
    // Rows must not move or vanish while somebody reads or writes.
    refetchOnWindowFocus: false,
    staleTime: 0,
  });
  const { mutate: send } = api.notifications.markSeen.useMutation({
    onSettled: () => utils.notifications.unread.invalidate(),
  });
  const { mutate: markAll } =
    api.notifications.markAllNotificationsAsRead.useMutation({
      onError: () => toast.failed("mark them as read"),
      onSettled: () => utils.notifications.invalidate(),
    });

  const waiting = useRef(new Map<string, string[]>());
  const seen = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const rows = [...waiting.current.values()];
    waiting.current.clear();
    if (rows.length === 0) return;
    utils.notifications.unread.setData(undefined, (current) => ({
      count: Math.max(0, (current?.count ?? 0) - rows.length),
    }));
    send({ ids: rows.flat().slice(0, 1_000) });
  }, [send, utils]);

  const markSeen = useCallback(
    (ids: string[]) => {
      const [key] = ids;
      if (!key || seen.current.has(key)) return;
      seen.current.add(key);
      waiting.current.set(key, ids);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SEND_AFTER_MS);
    },
    [flush],
  );

  // On closing: send the rest, and forget what is out of date now.
  useEffect(() => {
    const rows = seen.current;
    return () => {
      flush();
      if (rows.size > 0) void utils.notifications.feed.reset();
    };
  }, [flush, utils]);

  return {
    items: feed.data?.pages.flatMap((page) => page.items) ?? [],
    isLoading: feed.isLoading,
    isError: feed.isError && !feed.data,
    retry: () => void feed.refetch(),
    hasMore: feed.hasNextPage,
    loadMore: () => {
      if (!feed.isFetchingNextPage) void feed.fetchNextPage();
    },
    markSeen,
    markAll: () => {
      utils.notifications.unread.setData(undefined, { count: 0 });
      markAll();
    },
  };
}

/** Calls back once the element was visible for a moment. */
export function useSeen(onSeen: (() => void) | null) {
  const ref = useRef<HTMLLIElement>(null);
  const callback = useRef(onSeen);
  useEffect(() => {
    callback.current = onSeen;
  });
  const isOff = onSeen === null;
  useEffect(() => {
    if (!ref.current || isOff) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry?.isIntersecting) {
          timer = setTimeout(() => {
            if (document.visibilityState === "visible") callback.current?.();
          }, SEEN_AFTER_MS);
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(ref.current);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [isOff]);
  return ref;
}
