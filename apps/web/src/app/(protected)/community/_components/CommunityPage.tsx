"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from "@/trpc/react";
import { useClientSession } from "@/lib/auth/client";
import { GroupSidebar } from "./GroupSidebar";
import { ChatView } from "./ChatView";
import { cn } from "@tutly/utils";
import { EmptyState } from "@tutly/ui/empty-state";
import { MessagesSquare } from "lucide-react";

export function CommunityPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeGroupId, setActiveGroupId] = useState<string | null>(
    searchParams.get("g"),
  );
  const { data: session } = useClientSession();

  const {
    data: groups = [],
    isLoading,
    refetch,
  } = api.chat.getMyGroups.useQuery();

  // React to URL changes (e.g., "Message" button from profile page while already on community)
  useEffect(() => {
    const g = searchParams.get("g");
    if (g && g !== activeGroupId) setActiveGroupId(g);
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update URL when group changes
  useEffect(() => {
    if (activeGroupId) {
      router.replace(`/community?g=${activeGroupId}`, { scroll: false });
    } else {
      router.replace("/community", { scroll: false });
    }
  }, [activeGroupId, router]);

  // Auto-select first group on desktop
  useEffect(() => {
    if (!activeGroupId && groups.length > 0 && window.innerWidth >= 768) {
      setActiveGroupId(groups[0]!.id);
    }
  }, [groups, activeGroupId]);

  const currentUser = session?.user;
  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null;

  return (
    <div className="bg-card flex h-[calc(100dvh_-_7.5rem_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] overflow-hidden md:h-[calc(100vh-4rem)] md:rounded-xl md:border md:shadow-xs">
      <div
        className={cn(
          "bg-card flex flex-col md:border-r",
          "w-full md:w-80 md:shrink-0 lg:w-96",
          activeGroupId ? "hidden md:flex" : "flex",
        )}
      >
        <GroupSidebar
          groups={groups}
          isLoading={isLoading}
          activeGroupId={activeGroupId}
          onSelect={setActiveGroupId}
          onGroupCreated={(id) => {
            void refetch();
            setActiveGroupId(id);
          }}
          currentUserId={currentUser?.id ?? ""}
        />
      </div>

      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          activeGroupId ? "flex" : "hidden md:flex",
        )}
      >
        {activeGroup && currentUser ? (
          <ChatView
            group={activeGroup}
            currentUser={currentUser}
            onBack={() => setActiveGroupId(null)}
          />
        ) : (
          <EmptyState
            className="flex-1"
            icon={<MessagesSquare />}
            title="Select a conversation"
            description="Pick a conversation from the list to start chatting with your classmates and mentors."
          />
        )}
      </div>
    </div>
  );
}
