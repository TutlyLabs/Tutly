"use client";

import { useState } from "react";
import {
  Search,
  Plus,
  Users,
  BookOpen,
  MessageSquare,
  UserPlus,
  User,
  Image as ImageIcon,
  Paperclip,
} from "lucide-react";
import { UserAvatar } from "@/components/UserAvatar";
import { UserLink } from "@/components/UserLink";
import { Input } from "@tutly/ui/input";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";
import { EmptyState } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { cn } from "@tutly/utils";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { api } from "@/trpc/react";
import { CreateGroupDialog } from "./CreateGroupDialog";

interface GroupMember {
  userId: string;
  user: { id: string; name: string; username: string; image: string | null };
}

interface Group {
  id: string;
  name: string;
  type: string;
  image: string | null;
  course: { id: string; title: string; image: string | null } | null;
  messages: Array<{
    content: string;
    type: string;
    createdAt: Date;
    sender: { id: string; name: string };
  }>;
  members: Array<GroupMember>;
  memberRole: string;
  lastReadAt: Date | null;
  unreadCount: number;
}

interface GroupSidebarProps {
  groups: Group[];
  isLoading: boolean;
  activeGroupId: string | null;
  onSelect: (id: string) => void;
  currentUserId: string;
  onGroupCreated?: (id: string) => void;
}

export function GroupSidebar({
  groups,
  isLoading,
  activeGroupId,
  onSelect,
  currentUserId,
  onGroupCreated,
}: GroupSidebarProps) {
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showNewDM, setShowNewDM] = useState(false);
  const [activeTab, setActiveTab] = useState<"chats" | "people">("chats");

  const filtered = groups.filter((g) =>
    g.name.toLowerCase().includes(search.toLowerCase()),
  );

  const courseGroups = filtered.filter((g) => g.type === "COURSE");
  const mentorGroups = filtered.filter((g) => g.type === "MENTOR");
  const dmGroups = filtered.filter((g) => g.type === "DIRECT");
  const customGroups = filtered.filter((g) => g.type === "CUSTOM");

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
        <h2 className="text-foreground text-base font-semibold">Community</h2>
        <div className="flex items-center gap-1">
          {activeTab === "chats" && (
            <>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setShowNewDM(true)}
                title="New direct message"
                aria-label="New direct message"
              >
                <UserPlus />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setShowCreate(true)}
                title="New group"
                aria-label="New group"
              >
                <Plus />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tab switcher */}
      <div className="px-3 pt-3">
        <Tabs
          value={activeTab}
          onValueChange={(value) =>
            setActiveTab(value === "people" ? "people" : "chats")
          }
        >
          <TabsList className="w-full">
            <TabsTrigger value="chats" className="flex-1">
              Chats
            </TabsTrigger>
            <TabsTrigger value="people" className="flex-1">
              People
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Search */}
      <div className="px-3 py-3">
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder={
              activeTab === "chats" ? "Search conversations…" : "Search people…"
            }
            aria-label={
              activeTab === "chats" ? "Search conversations" : "Search people"
            }
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Group list / People list */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "people" && (
          <PeopleList
            query={search}
            onDM={(groupId) => {
              setActiveTab("chats");
              onSelect(groupId);
              onGroupCreated?.(groupId);
            }}
            currentUserId={currentUserId}
          />
        )}
        {activeTab === "chats" && (
          <>
            {isLoading ? (
              <GroupListSkeleton />
            ) : (
              <>
                {courseGroups.length > 0 && (
                  <GroupSection
                    label="Course channels"
                    icon={<BookOpen className="size-3.5" />}
                    groups={courseGroups}
                    activeGroupId={activeGroupId}
                    onSelect={onSelect}
                    currentUserId={currentUserId}
                  />
                )}
                {mentorGroups.length > 0 && (
                  <GroupSection
                    label="Mentor cohorts"
                    icon={<Users className="size-3.5" />}
                    groups={mentorGroups}
                    activeGroupId={activeGroupId}
                    onSelect={onSelect}
                    currentUserId={currentUserId}
                  />
                )}
                {dmGroups.length > 0 && (
                  <GroupSection
                    label="Direct messages"
                    icon={<MessageSquare className="size-3.5" />}
                    groups={dmGroups}
                    activeGroupId={activeGroupId}
                    onSelect={onSelect}
                    currentUserId={currentUserId}
                  />
                )}
                {customGroups.length > 0 && (
                  <GroupSection
                    label="Groups"
                    icon={<Users className="size-3.5" />}
                    groups={customGroups}
                    activeGroupId={activeGroupId}
                    onSelect={onSelect}
                    currentUserId={currentUserId}
                  />
                )}
                {filtered.length === 0 && (
                  <EmptyState
                    icon={<MessageSquare />}
                    title={
                      search ? "No conversations found" : "No conversations yet"
                    }
                    description={
                      search
                        ? "Try a different name."
                        : "Start a direct message or create a group to get going."
                    }
                    action={
                      search ? undefined : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setShowNewDM(true)}
                        >
                          <UserPlus />
                          New message
                        </Button>
                      )
                    }
                  />
                )}
              </>
            )}
          </>
        )}
      </div>

      <CreateGroupDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={(id) => {
          onSelect(id);
          onGroupCreated?.(id);
        }}
      />
      <NewDMDialog
        open={showNewDM}
        onClose={() => setShowNewDM(false)}
        onSelect={(id) => {
          onSelect(id);
          onGroupCreated?.(id);
        }}
      />
    </div>
  );
}

function GroupSection({
  label,
  icon,
  groups,
  activeGroupId,
  onSelect,
  currentUserId,
}: {
  label: string;
  icon: React.ReactNode;
  groups: Group[];
  activeGroupId: string | null;
  onSelect: (id: string) => void;
  currentUserId: string;
}) {
  return (
    <div className="py-1">
      <div className="text-muted-foreground flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium">
        {icon}
        {label}
      </div>
      {groups.map((group) => (
        <GroupItem
          key={group.id}
          group={group}
          isActive={group.id === activeGroupId}
          onSelect={onSelect}
          currentUserId={currentUserId}
        />
      ))}
    </div>
  );
}

function GroupItem({
  group,
  isActive,
  onSelect,
  currentUserId,
}: {
  group: Group;
  isActive: boolean;
  onSelect: (id: string) => void;
  currentUserId: string;
}) {
  const lastMsg = group.messages[0];
  const isOwnLast = lastMsg?.sender.id === currentUserId;

  // For DM groups, show the other person's info
  const dmOther =
    group.type === "DIRECT"
      ? group.members.find((m) => m.userId !== currentUserId)?.user
      : null;

  const displayName = dmOther?.name ?? group.name;
  const avatar = dmOther?.image ?? group.image ?? group.course?.image;

  const hasUnread = !isActive && group.unreadCount > 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(group.id)}
      aria-current={isActive ? "true" : undefined}
      className={cn(
        "focus-visible:ring-ring flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
        isActive ? "bg-accent" : "hover:bg-muted/60",
      )}
    >
      <GroupAvatar name={displayName} image={avatar} size={40} />

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-foreground truncate text-sm font-medium">
            {displayName}
          </span>
          {lastMsg && (
            <span
              className={cn(
                "shrink-0 text-xs tabular-nums",
                hasUnread
                  ? "text-primary font-medium"
                  : "text-muted-foreground",
              )}
            >
              {formatDistanceToNow(new Date(lastMsg.createdAt), {
                addSuffix: false,
              })}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1 text-sm",
              hasUnread ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {lastMsg ? (
              lastMsg.type === "ACTIVITY" ? (
                <span className="truncate italic">{lastMsg.content}</span>
              ) : (
                <>
                  <span className="shrink-0">
                    {isOwnLast
                      ? "You:"
                      : `${lastMsg.sender.name.split(" ")[0]}:`}
                  </span>
                  {lastMsg.type === "IMAGE" ? (
                    <>
                      <ImageIcon className="size-3.5 shrink-0" />
                      <span className="truncate">Photo</span>
                    </>
                  ) : lastMsg.type === "FILE" ? (
                    <>
                      <Paperclip className="size-3.5 shrink-0" />
                      <span className="truncate">File</span>
                    </>
                  ) : (
                    <span className="truncate">{lastMsg.content}</span>
                  )}
                </>
              )
            ) : (
              <span className="truncate">No messages yet</span>
            )}
          </p>
          {hasUnread && (
            <span className="bg-primary text-primary-foreground flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums">
              {group.unreadCount > 99 ? "99+" : group.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export function GroupAvatar({
  name,
  image,
  size = 40,
}: {
  name: string;
  image?: string | null;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);

  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const colors = [
    "bg-primary/10 text-primary",
    "bg-success/12 text-success",
    "bg-warning/12 text-warning",
    "bg-info/12 text-info",
    "bg-muted text-muted-foreground",
  ];
  const color = colors[name.charCodeAt(0) % colors.length];

  if (image && !imgError) {
    return (
      <img
        src={image}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size, minWidth: size, minHeight: size }}
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-medium",
        color,
      )}
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        fontSize: size * 0.35,
      }}
    >
      {initials}
    </div>
  );
}

function NewDMDialog({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (groupId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const utils = api.useUtils();

  const { data: results = [] } = api.chat.searchUsers.useQuery(
    { query },
    { enabled: query.length >= 2 },
  );

  const createDM = api.chat.createOrGetDM.useMutation({
    onSuccess: async (data) => {
      await utils.chat.getMyGroups.invalidate();
      onSelect(data.groupId);
      onClose();
      setQuery("");
    },
    onError: () => toast.error("Could not open conversation"),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          onClose();
          setQuery("");
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New direct message</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            placeholder="Search people…"
            aria-label="Search people"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
        <div className="-mx-1 max-h-64 overflow-y-auto">
          {query.length < 2 && (
            <p className="text-muted-foreground px-1 py-6 text-center text-sm">
              Type a name or username to search.
            </p>
          )}
          {query.length >= 2 && results.length === 0 && (
            <p className="text-muted-foreground px-1 py-6 text-center text-sm">
              No people found.
            </p>
          )}
          {results.map((user: any) => (
            <button
              key={user.id}
              type="button"
              onClick={() => createDM.mutate({ targetUserId: user.id })}
              disabled={createDM.isPending}
              className="hover:bg-muted/60 focus-visible:ring-ring flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
            >
              <UserAvatar src={user.image} name={user.name} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-foreground truncate text-sm font-medium">
                  {user.name}
                </p>
                <p className="text-muted-foreground text-xs">
                  @{user.username}
                </p>
              </div>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const ROLE_VARIANTS: Record<
  string,
  "warning" | "info" | "muted" | "secondary"
> = {
  INSTRUCTOR: "warning",
  MENTOR: "info",
  STUDENT: "muted",
  ADMIN: "secondary",
};

function PeopleList({
  query,
  onDM,
  currentUserId,
}: {
  query: string;
  onDM: (groupId: string) => void;
  currentUserId: string;
}) {
  const utils = api.useUtils();
  const { data: users = [], isLoading } = api.chat.searchUsers.useQuery(
    { query },
    { staleTime: 60000 },
  );

  const createDM = api.chat.createOrGetDM.useMutation({
    onSuccess: async (data) => {
      await utils.chat.getMyGroups.invalidate();
      onDM(data.groupId);
    },
    onError: () => toast.error("Could not start conversation"),
  });

  if (isLoading) return <GroupListSkeleton />;

  if (users.length === 0) {
    return (
      <EmptyState
        icon={<User />}
        title={query ? "No people found" : "No members yet"}
        description={
          query
            ? "Try a different name or username."
            : "People in your courses will appear here."
        }
      />
    );
  }

  return (
    <div className="py-1">
      {users.map((u: any) => (
        <div
          key={u.id}
          className="hover:bg-muted/60 flex min-h-14 items-center gap-3 px-4 py-2 transition-colors"
        >
          <UserLink
            username={u.username}
            className="flex min-w-0 flex-1 items-center gap-3 no-underline"
          >
            <UserAvatar src={u.image} name={u.name} size={36} />
            <div className="min-w-0 flex-1">
              <p className="text-foreground truncate text-sm font-medium">
                {u.name}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                @{u.username}
              </p>
            </div>
          </UserLink>
          <div className="flex shrink-0 items-center gap-1">
            <Badge variant={ROLE_VARIANTS[u.role] ?? "muted"}>
              {u.role.charAt(0) + u.role.slice(1).toLowerCase()}
            </Badge>
            {u.id !== currentUserId && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => createDM.mutate({ targetUserId: u.id })}
                disabled={createDM.isPending}
                title="Send message"
                aria-label={`Message ${u.name}`}
              >
                <MessageSquare />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function GroupListSkeleton() {
  return (
    <div className="py-1">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-2.5">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}
