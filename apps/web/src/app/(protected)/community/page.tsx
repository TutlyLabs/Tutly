"use client";

import dynamic from "next/dynamic";

import { ChatListSkeleton } from "@/components/chat/ChatList";
import { PageLayout } from "@/components/PageLayout";
import { useLook } from "@/lib/use-look";

const Chats = dynamic(
  () => import("./_components/Chats").then((m) => m.Chats),
  { loading: () => <ChatListSkeleton /> },
);
const CommunityPage = dynamic(() =>
  import("./_components/CommunityPage").then((m) => m.CommunityPage),
);

export default function Community() {
  if (useLook() === "new") return <Chats />;
  return (
    <PageLayout className="!p-0">
      <CommunityPage />
    </PageLayout>
  );
}
