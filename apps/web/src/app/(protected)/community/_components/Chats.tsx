"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import type { ChatPerson } from "@/components/chat/chats";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { ChatList, ChatListSkeleton } from "@/components/chat/ChatList";
import { Conversation } from "@/components/chat/Conversation";
import { NewMessage } from "@/components/chat/NewMessage";
import { NoticesPane } from "@/components/college-notices/NoticesPane";
import { NOTICES } from "@/components/college-notices/words";
import { useIsPhone } from "@/hooks/use-is-phone";
import { useLayoutOptions } from "@/hooks/use-layout-options";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { toast } from "@tutly/ui/toast";

const HOME = "/community";
const LIST_EVERY_MS = 20_000;

/** The chats beside the open one. On a phone the open one covers the list. */
export function Chats() {
  const { user } = useAuthSession();
  const isPhone = useIsPhone();
  const router = useRouter();
  const asked = useSearchParams().get("g");
  const utils = api.useUtils();
  const [isWriting, setWriting] = useState(false);
  const { data, isError, refetch } = api.chat.list.useQuery(undefined, {
    refetchInterval: LIST_EVERY_MS,
  });
  const chosen = data?.chats.find(({ id }) => id === asked);
  const byDefault = isPhone === false && !chosen;
  const showsNotices =
    data?.notices != null &&
    (asked === NOTICES || (byDefault && data.chats.length === 0));
  const active =
    chosen ?? (byDefault && !showsNotices ? data?.chats[0] : undefined);
  // An open chat has a phone for itself.
  useLayoutOptions({
    hideCrisp: isPhone ?? false,
    hideSidebar: isPhone === true && (active !== undefined || showsNotices),
  });

  const open = (chatId: string) => {
    const url = `${HOME}?g=${chatId}`;
    // The back button of a phone leads to the list.
    if (isPhone) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  };
  const openNew = async (chatId: string) => {
    await utils.chat.list.invalidate();
    open(chatId);
  };
  const direct = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => openNew(groupId),
    onError: () => toast.failed("open the chat"),
  });
  const writeTo = (targetUserId: string) => {
    if (!direct.isPending) direct.mutate({ targetUserId });
  };

  // The top bar says it on a desktop.
  const heading = <h1 className="text-title mb-3 md:sr-only">Community</h1>;
  const dialog = (
    <NewMessage
      isOpen={isWriting}
      onClose={() => setWriting(false)}
      onOpenChat={openNew}
    />
  );
  if (isError && !data) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        {heading}
        <LoadError onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!data || !user || isPhone === null) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        {heading}
        <div className="md:w-79">
          <ChatListSkeleton />
        </div>
      </div>
    );
  }
  if (data.chats.length + data.mentors.length === 0 && !data.notices) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        {heading}
        <EmptyPage
          thing="speech"
          title="No group yet"
          action={<Button onClick={() => setWriting(true)}>New message</Button>}
        >
          Every course has a group. It shows here when your college adds you.
        </EmptyPage>
        {dialog}
      </div>
    );
  }

  const list = (
    <ChatList
      list={data}
      myId={user.id}
      activeId={showsNotices ? NOTICES : (active?.id ?? null)}
      onOpen={open}
      onWrite={({ id }: ChatPerson) => writeTo(id)}
      onNew={() => setWriting(true)}
    />
  );
  const toList = () => router.replace(HOME, { scroll: false });
  const notices = showsNotices && (
    <NoticesPane
      canWrite={data.notices?.canWrite ?? false}
      isPhone={isPhone}
      onBack={toList}
      onAsk={writeTo}
    />
  );
  const conversation = active && (
    <Conversation
      key={active.id}
      chat={active}
      user={user}
      isPhone={isPhone}
      onBack={toList}
    />
  );

  return (
    // One tree for both widths, so that turning a tablet loses nothing.
    <div
      className={
        isPhone
          ? "contents"
          : // As high as the window. Only the two columns scroll.
            "mx-auto -mb-10 grid h-[calc(100%+2.5rem)] max-w-[73.5rem] grid-cols-[15rem_minmax(0,1fr)] gap-5 lg:grid-cols-[19.75rem_minmax(0,1fr)] lg:gap-6"
      }
    >
      {heading}
      {list}
      {notices || conversation}
      {dialog}
    </div>
  );
}
