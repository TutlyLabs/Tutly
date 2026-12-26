"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { SessionUser } from "@/lib/auth";
import { randomKey } from "@/lib/idempotency-key";
import { api } from "@/trpc/react";

import type { Chat, Message } from "./chats";

const NEW_EVERY_MS = 3_000;
/** Also shows what others deleted, and reactions to older messages. */
const ALL_EVERY_MS = 30_000;
const NEVER = new Date(0);

export interface Unsent {
  key: string;
  content: string;
  type: "TEXT" | "IMAGE" | "FILE";
  fileName?: string;
  replyTo: Message | null;
  hasFailed: boolean;
}

/** What could not be sent stays, also after opening another chat. */
const unsentOf = new Map<string, Unsent[]>();

const inOrder = (a: Message, b: Message) =>
  a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1);

export function useMessages(chat: Chat, me: SessionUser) {
  const groupId = chat.id;
  const utils = api.useUtils();
  const history = api.chat.getMessages.useInfiniteQuery(
    { groupId },
    {
      getNextPageParam: (page) => page.nextCursor,
      staleTime: 0,
      refetchInterval: ALL_EVERY_MS,
    },
  );
  const loaded = useMemo(
    () =>
      [...(history.data?.pages ?? [])]
        .reverse()
        .flatMap(({ messages }) => messages),
    [history.data],
  );
  const since = loaded[loaded.length - 1]?.createdAt ?? NEVER;
  const { data: latest } = api.chat.getNewMessages.useQuery(
    { groupId, since },
    { enabled: history.isSuccess, refetchInterval: NEW_EVERY_MS, staleTime: 0 },
  );
  const [sent, setSent] = useState<Message[]>([]);
  const messages = useMemo(() => {
    // The newer answer wins, because reactions change.
    const all = new Map<string, Message>();
    for (const message of [...sent, ...loaded, ...(latest ?? [])]) {
      all.set(message.id, message);
    }
    return [...all.values()].sort(inOrder);
  }, [loaded, latest, sent]);

  const newFrom = useNewFrom(chat, me.id, history.isSuccess ? messages : null);
  useRead(groupId, history.isSuccess, messages[messages.length - 1]?.id);

  const [unsent, setUnsent] = useState<Unsent[]>(
    () => unsentOf.get(groupId) ?? [],
  );
  useEffect(() => {
    unsentOf.set(
      groupId,
      unsent.map((item) => ({ ...item, hasFailed: true })),
    );
  }, [groupId, unsent]);

  const { mutateAsync } = api.chat.sendMessage.useMutation({
    // It is said below the message.
    onError: () => undefined,
  });
  const post = useCallback(
    async (item: Unsent) => {
      const { key, content, type, fileName, replyTo } = item;
      const others = (list: Unsent[]) => list.filter((one) => one.key !== key);
      setUnsent((list) => [...others(list), { ...item, hasFailed: false }]);
      try {
        const message = await mutateAsync({
          ...{ groupId, content, type, idempotencyKey: key },
          replyToId: replyTo?.id,
          ...(fileName && { metadata: { fileName } }),
        });
        setSent((list) => [...list, message]);
        setUnsent(others);
        // Somebody may have left the chat meanwhile.
        unsentOf.set(groupId, others(unsentOf.get(groupId) ?? []));
        void utils.chat.list.invalidate();
      } catch {
        setUnsent((list) => [...others(list), { ...item, hasFailed: true }]);
      }
    },
    [groupId, mutateAsync, utils],
  );

  return {
    messages,
    unsent,
    newFrom,
    isLoading: history.isLoading,
    isError: history.isError && !history.data,
    retry: () => void history.refetch(),
    hasOlder: history.hasNextPage,
    isLoadingOlder: history.isFetchingNextPage,
    loadOlder: async () => {
      if (!history.isFetchingNextPage) await history.fetchNextPage();
    },
    refresh: () => {
      void utils.chat.getMessages.invalidate({ groupId });
      void utils.chat.getNewMessages.invalidate({ groupId });
      void utils.chat.getPinnedMessages.invalidate({ groupId });
      void utils.chat.list.invalidate();
    },
    send: (message: Omit<Unsent, "key" | "hasFailed">) =>
      void post({ ...message, key: randomKey(), hasFailed: false }),
    sendAgain: (item: Unsent) => void post(item),
    drop: (item: Unsent) =>
      setUnsent((list) => list.filter(({ key }) => key !== item.key)),
  };
}

/** The first message that was new when the chat was opened. It stays there. */
function useNewFrom(chat: Chat, myId: string, messages: Message[] | null) {
  const [newFrom, setNewFrom] = useState<string | null | undefined>();
  if (newFrom === undefined && messages) {
    const { lastReadAt, unread } = chat;
    const first =
      lastReadAt &&
      unread > 0 &&
      messages.find(
        ({ createdAt, sender, deletedAt }) =>
          createdAt > lastReadAt && sender.id !== myId && !deletedAt,
      );
    setNewFrom(first ? first.id : null);
  }
  return newFrom ?? null;
}

/** Tells the server, while the chat is really on the screen. */
function useRead(groupId: string, isReady: boolean, newest?: string) {
  const utils = api.useUtils();
  const { mutate } = api.chat.markRead.useMutation({
    onSuccess: () => {
      void utils.chat.list.invalidate();
      void utils.chat.getUnreadCount.invalidate();
      void utils.notifications.unread.invalidate();
    },
    onError: () => undefined,
  });
  const told = useRef<string | null>(null);
  useEffect(() => {
    if (!isReady) return;
    const read = () => {
      const state = newest ?? "empty";
      if (document.visibilityState !== "visible" || told.current === state) {
        return;
      }
      told.current = state;
      mutate({ groupId });
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [groupId, isReady, newest, mutate]);
}
