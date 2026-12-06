"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Info,
  Smile,
  Send,
  Reply,
  X,
  Trash2,
  CornerDownLeft,
  ChevronUp,
  Search,
  Paperclip,
  FileIcon,
  Pin,
  PinOff,
  ZoomIn,
  Copy,
  Check as CheckIcon,
  ChevronDown,
  MessageSquare,
  Loader2,
} from "lucide-react";
import { Button } from "@tutly/ui/button";
import { Textarea } from "@tutly/ui/textarea";
import { Input } from "@tutly/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@tutly/ui/dialog";
import { EmptyState } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { api } from "@/trpc/react";
import { cn } from "@tutly/utils";
import { format, isToday, isYesterday, isSameDay } from "date-fns";
import { toast } from "sonner";
import { GroupAvatar } from "./GroupSidebar";
import { GroupInfoSheet } from "./GroupInfoSheet";
import { UserAvatar } from "@/components/UserAvatar";
import { UserLink } from "@/components/UserLink";
import { useFileUpload } from "@/components/useFileUpload";
import { FileType } from "@tutly/db/browser";

const POLL_MS = 3000;
const COMMON_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

interface User {
  id: string;
  name: string;
  username: string;
  image?: string | null;
  role?: string;
}

interface Group {
  id: string;
  name: string;
  type: string;
  image: string | null;
  memberRole?: string;
  members: Array<{
    userId: string;
    user?: { id: string; name: string; username: string; image: string | null };
  }>;
}

interface Message {
  id: string;
  content: string;
  type: string;
  isPinned: boolean;
  senderId: string;
  createdAt: Date;
  deletedAt: Date | null;
  metadata: any;
  sender: { id: string; name: string; username: string; image: string | null };
  replyTo: { id: string; content: string; sender: { name: string } } | null;
  reactions: Array<{
    id: string;
    emoji: string;
    userId: string;
    user: { id: string; name: string };
  }>;
}

export function ChatView({
  group,
  currentUser,
  onBack,
}: {
  group: Group;
  currentUser: User;
  onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sinceDate, setSinceDate] = useState(() => new Date());
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [olderMessages, setOlderMessages] = useState<Message[]>([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [showPinned, setShowPinned] = useState(false);

  const postingPolicy = (group as any).postingPolicy ?? "EVERYONE";
  const canPost = postingPolicy === "EVERYONE" || group.memberRole === "ADMIN";

  const jumpToMessage = useCallback((id: string) => {
    const el = scrollAreaRef.current?.querySelector(
      `[data-message-id="${id}"]`,
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      (el as HTMLElement).classList.add("bg-primary/10");
      setTimeout(
        () => (el as HTMLElement).classList.remove("bg-primary/10"),
        1500,
      );
    }
  }, []);
  const mentionStartRef = useRef<number>(-1);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isInitialLoad = useRef(true);
  const utils = api.useUtils();

  // Compute mention suggestions from group members
  const mentionCandidates =
    mentionQuery !== null
      ? group.members
          .filter(
            (m): m is typeof m & { user: NonNullable<typeof m.user> } =>
              !!m.user && m.userId !== currentUser.id,
          )
          .map((m) => m.user)
          .filter(
            (u) =>
              u.username.toLowerCase().includes(mentionQuery.toLowerCase()) ||
              u.name.toLowerCase().includes(mentionQuery.toLowerCase()),
          )
          .slice(0, 6)
      : [];

  const { data: msgData, isLoading } = api.chat.getMessages.useQuery(
    { groupId: group.id },
    { staleTime: 0 },
  );

  const { data: olderData, isFetching: loadingOlder } =
    api.chat.getMessages.useQuery(
      { groupId: group.id, cursor },
      { enabled: !!cursor, staleTime: 60000 },
    );

  // Accumulate older messages when cursor loads
  useEffect(() => {
    if (olderData?.messages) {
      setOlderMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const fresh = olderData.messages.filter(
          (m: Message) => !existingIds.has(m.id),
        );
        return [...fresh, ...prev];
      });
    }
  }, [olderData]);

  // Reset state on group change
  useEffect(() => {
    setOlderMessages([]);
    setCursor(undefined);
    setShowPinned(false);
    setMentionQuery(null);
    setShowSearch(false);
    setSearchQuery("");
  }, [group.id]);

  const { data: newMsgs = [] } = api.chat.getNewMessages.useQuery(
    { groupId: group.id, since: sinceDate },
    { refetchInterval: POLL_MS, staleTime: 0 },
  );

  const send = api.chat.sendMessage.useMutation({
    onSuccess: () => {
      setSinceDate(new Date());
      void utils.chat.getMessages.invalidate({ groupId: group.id });
      void utils.chat.getMyGroups.invalidate();
    },
    onError: () => toast.error("Failed to send message"),
  });

  const del = api.chat.deleteMessage.useMutation({
    onSuccess: () =>
      void utils.chat.getMessages.invalidate({ groupId: group.id }),
  });

  const react = api.chat.toggleReaction.useMutation({
    onSuccess: () =>
      void utils.chat.getMessages.invalidate({ groupId: group.id }),
  });

  const pin = api.chat.togglePin.useMutation({
    onSuccess: () => {
      void utils.chat.getMessages.invalidate({ groupId: group.id });
      void utils.chat.getPinnedMessages.invalidate({ groupId: group.id });
    },
  });

  const { data: pinnedMessages = [] } = api.chat.getPinnedMessages.useQuery(
    { groupId: group.id },
    { staleTime: 30000 },
  );

  const markRead = api.chat.markRead.useMutation();

  const { uploadFile } = useFileUpload({
    fileType: FileType.ATTACHMENT,
    onUpload: async (file) => {
      if (!file?.publicUrl) return;
      const isImage = file.name.match(/\.(jpg|jpeg|png|gif|webp|svg)$/i);
      await send.mutateAsync({
        groupId: group.id,
        content: file.publicUrl,
        type: isImage ? "IMAGE" : "FILE",
        metadata: { fileName: file.name },
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
    },
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setIsUploadingFile(true);
    try {
      await uploadFile(file);
    } catch {
      toast.error("Failed to upload file");
    } finally {
      setIsUploadingFile(false);
    }
  };

  // Mark as read + reset scroll tracking when group changes
  useEffect(() => {
    isInitialLoad.current = true;
    markRead.mutate({ groupId: group.id });
  }, [group.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Merge older + initial + polled messages, deduplicated
  const baseMessages = msgData?.messages ?? [];
  const allMessages: Message[] = [
    ...olderMessages.filter(
      (om) => !baseMessages.some((m: Message) => m.id === om.id),
    ),
    ...baseMessages,
    ...newMsgs.filter(
      (nm: Message) => !baseMessages.some((m: Message) => m.id === nm.id),
    ),
  ].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  const hasMore = !!(msgData?.nextCursor || (olderData?.nextCursor && cursor));
  const nextCursorForLoad = olderData?.nextCursor ?? msgData?.nextCursor;

  const searchTrimmed = searchQuery.trim().toLowerCase();
  const displayMessages = searchTrimmed
    ? allMessages.filter((m) => m.content.toLowerCase().includes(searchTrimmed))
    : allMessages;

  // Scroll to bottom: instant on initial load, smooth when near bottom for new messages
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    if (isInitialLoad.current) {
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
      isInitialLoad.current = false;
    } else {
      const isNearBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      if (isNearBottom)
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [allMessages.length]);

  const handleSend = useCallback(async () => {
    const content = text.trim();
    if (!content) return;
    setText("");
    setReplyTo(null);
    setMentionQuery(null);
    await send.mutateAsync({
      groupId: group.id,
      content,
      replyToId: replyTo?.id,
    });
  }, [text, group.id, replyTo, send]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    const pos = e.target.selectionStart ?? val.length;
    // Detect @mention: find last @ before cursor with no space after it
    const textUpToCursor = val.slice(0, pos);
    const match = textUpToCursor.match(/@(\w*)$/);
    if (match) {
      mentionStartRef.current = pos - match[0].length;
      setMentionQuery(match[1] ?? "");
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const applyMention = (user: { username: string; name: string }) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const before = text.slice(0, mentionStartRef.current);
    const after = text.slice(ta.selectionStart ?? text.length);
    const newText = `${before}@${user.username} ${after}`;
    setText(newText);
    setMentionQuery(null);
    setTimeout(() => {
      ta.focus();
      const newPos = before.length + user.username.length + 2;
      ta.setSelectionRange(newPos, newPos);
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mentionQuery !== null && mentionCandidates.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIndex((i) => Math.min(i + 1, mentionCandidates.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        const candidate = mentionCandidates[mentionIndex];
        if (candidate) applyMention(candidate);
        return;
      }
      if (e.key === "Escape") {
        setMentionQuery(null);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  // For DM groups, show the other person's info
  const dmOther =
    group.type === "DIRECT"
      ? group.members.find((m) => m.userId !== currentUser.id)?.user
      : null;
  const headerName = dmOther?.name ?? group.name;
  const headerImage = dmOther?.image ?? group.image;
  const headerSub =
    group.type === "DIRECT"
      ? dmOther
        ? `@${dmOther.username}`
        : "Direct message"
      : `${group.members.length} members`;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b px-2 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          className="size-11 md:hidden"
          onClick={onBack}
          aria-label="Back to conversations"
        >
          <ArrowLeft />
        </Button>
        {dmOther ? (
          <UserLink username={dmOther.username} className="no-underline">
            <GroupAvatar name={headerName} image={headerImage} size={36} />
          </UserLink>
        ) : (
          <GroupAvatar name={headerName} image={headerImage} size={36} />
        )}
        <div className="min-w-0 flex-1">
          {dmOther ? (
            <UserLink username={dmOther.username} className="block">
              <p className="text-foreground truncate text-sm font-semibold">
                {headerName}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {headerSub}
              </p>
            </UserLink>
          ) : (
            <>
              <p className="text-foreground truncate text-sm font-semibold">
                {headerName}
              </p>
              <p className="text-muted-foreground truncate text-xs tabular-nums">
                {headerSub}
              </p>
            </>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className={cn(showSearch && "bg-accent")}
          onClick={() => {
            setShowSearch((s) => !s);
            setSearchQuery("");
          }}
          title="Search messages"
          aria-label="Search messages"
          aria-pressed={showSearch}
        >
          <Search />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setShowInfo(true)}
          title="Conversation info"
          aria-label="Conversation info"
        >
          <Info />
        </Button>
      </div>

      {/* Pinned messages banner */}
      {pinnedMessages.length > 0 && !showSearch && (
        <>
          <button
            type="button"
            onClick={() => setShowPinned((v) => !v)}
            aria-expanded={showPinned}
            className="bg-muted/50 hover:bg-muted focus-visible:ring-ring flex min-h-10 w-full items-center gap-2 border-b px-4 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
          >
            <Pin className="text-primary size-4 shrink-0" />
            <p className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
              <span className="text-foreground font-medium">Pinned</span>{" "}
              {pinnedMessages[0]?.type === "IMAGE"
                ? "Photo"
                : pinnedMessages[0]?.content}
            </p>
            <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs tabular-nums">
              {pinnedMessages.length > 1
                ? `${pinnedMessages.length} pinned`
                : "1 pinned"}
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform",
                  showPinned && "rotate-180",
                )}
              />
            </span>
          </button>
          {showPinned && (
            <div className="bg-muted/50 max-h-48 divide-y overflow-y-auto border-b">
              {pinnedMessages.map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    setShowPinned(false);
                    jumpToMessage(pm.id);
                  }}
                  className="hover:bg-muted focus-visible:ring-ring flex w-full items-start gap-2 px-4 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
                >
                  <Pin className="text-primary mt-0.5 size-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground text-xs font-medium">
                      {pm.sender.name}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {pm.type === "IMAGE"
                        ? "Photo"
                        : pm.type === "FILE"
                          ? "File"
                          : pm.content}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {/* Search bar */}
      {showSearch && (
        <div className="flex items-center gap-2 border-b px-3 py-2 sm:px-4">
          <div className="relative flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              autoFocus
              placeholder="Search messages…"
              aria-label="Search messages"
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          {searchTrimmed && (
            <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
              {displayMessages.length} result
              {displayMessages.length !== 1 ? "s" : ""}
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label="Close search"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery("");
            }}
          >
            <X />
          </Button>
        </div>
      )}

      {/* Messages */}
      <div
        ref={scrollAreaRef}
        className="flex-1 space-y-1 overflow-y-auto px-3 py-3 sm:px-4"
      >
        {isLoading && <MessagesSkeleton />}
        {!isLoading && hasMore && !searchTrimmed && (
          <div className="flex justify-center py-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              disabled={loadingOlder}
              onClick={() => setCursor(nextCursorForLoad)}
            >
              <ChevronUp />
              {loadingOlder ? "Loading…" : "Load earlier messages"}
            </Button>
          </div>
        )}
        {!isLoading && displayMessages.length === 0 && (
          <EmptyState
            className="h-full"
            icon={searchTrimmed ? <Search /> : <MessageSquare />}
            title={searchTrimmed ? "No matching messages" : "No messages yet"}
            description={
              searchTrimmed
                ? `Nothing in this conversation matches "${searchQuery}".`
                : canPost
                  ? "Send the first message to start the conversation."
                  : "Messages posted here will show up in this space."
            }
          />
        )}
        {displayMessages.map((msg, i) => {
          const prev = displayMessages[i - 1];
          const showDate =
            !prev ||
            !isSameDay(new Date(msg.createdAt), new Date(prev.createdAt));
          const showAvatar =
            !searchTrimmed &&
            (!prev ||
              prev.senderId !== msg.senderId ||
              new Date(msg.createdAt).getTime() -
                new Date(prev.createdAt).getTime() >
                5 * 60 * 1000);

          return (
            <div
              key={msg.id}
              data-message-id={msg.id}
              className="rounded-lg transition-colors duration-300"
            >
              {showDate && <DateDivider date={new Date(msg.createdAt)} />}
              {msg.type === "ACTIVITY" ? (
                <ActivityMessage message={msg} />
              ) : msg.deletedAt ? (
                <DeletedMessage
                  message={msg}
                  isMine={msg.senderId === currentUser.id}
                  showAvatar={showAvatar}
                />
              ) : (
                <ChatMessage
                  message={msg}
                  isMine={msg.senderId === currentUser.id}
                  showAvatar={showAvatar}
                  onReply={setReplyTo}
                  onDelete={() => del.mutate({ messageId: msg.id })}
                  onReact={(emoji) =>
                    react.mutate({ messageId: msg.id, emoji })
                  }
                  onPin={() => pin.mutate({ messageId: msg.id })}
                  currentUserId={currentUser.id}
                  onJumpToMessage={jumpToMessage}
                />
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Reply preview */}
      {replyTo && !showSearch && (
        <div className="bg-muted/50 flex items-center gap-2 border-t px-4 py-2">
          <Reply className="text-primary size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-primary text-xs font-medium">
              {replyTo.sender.name}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {replyTo.content}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label="Cancel reply"
            onClick={() => setReplyTo(null)}
          >
            <X />
          </Button>
        </div>
      )}

      {/* Input */}
      {!showSearch && !canPost ? (
        <div className="bg-muted/50 border-t px-4 py-3 text-center">
          <p className="text-muted-foreground text-sm">
            You are not allowed to post in this group.
          </p>
        </div>
      ) : !showSearch ? (
        <div className="bg-card flex shrink-0 items-end gap-2 border-t px-3 py-2 sm:px-4">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip,.txt"
            onChange={handleFileChange}
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingFile || send.isPending}
            title="Attach file"
            aria-label="Attach file"
          >
            {isUploadingFile ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Paperclip />
            )}
          </Button>
          <div className="relative flex-1">
            {mentionQuery !== null && mentionCandidates.length > 0 && (
              <div className="bg-popover text-popover-foreground absolute bottom-full left-0 z-20 mb-1 w-64 max-w-full overflow-hidden rounded-lg border p-1 shadow-md">
                {mentionCandidates.map((u, i) => (
                  <button
                    key={u.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyMention(u);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                      i === mentionIndex ? "bg-accent" : "hover:bg-muted/60",
                    )}
                  >
                    <UserAvatar src={u.image} name={u.name} size={24} />
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm font-medium">
                        {u.name}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        @{u.username}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <Textarea
              ref={textareaRef}
              placeholder="Message…"
              aria-label="Message"
              className="max-h-32 min-h-11 w-full resize-none py-2.5"
              rows={1}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
            />
          </div>
          <Button
            size="icon"
            className="size-11 shrink-0"
            onClick={handleSend}
            disabled={!text.trim() || send.isPending}
            aria-label="Send message"
          >
            <Send />
          </Button>
        </div>
      ) : null}

      <GroupInfoSheet
        groupId={group.id}
        open={showInfo}
        onClose={() => setShowInfo(false)}
        currentUserId={currentUser.id}
      />
    </div>
  );
}

function renderContent(text: string, isMine: boolean) {
  const parts = text.split(/(@\w+)/g);
  return parts.map((part, i) => {
    if (/^@\w+$/.test(part)) {
      const username = part.slice(1);
      return (
        <UserLink
          key={i}
          username={username}
          stopPropagation
          className={cn(
            "font-semibold",
            isMine ? "text-primary-foreground underline" : "text-primary",
          )}
        >
          {part}
        </UserLink>
      );
    }
    return part;
  });
}

function ChatMessage({
  message,
  isMine,
  showAvatar,
  onReply,
  onDelete,
  onReact,
  onPin,
  onJumpToMessage,
  currentUserId,
}: {
  message: Message;
  isMine: boolean;
  showAvatar: boolean;
  onReply: (m: Message) => void;
  onDelete: () => void;
  onReact: (emoji: string) => void;
  onPin: () => void;
  onJumpToMessage: (id: string) => void;
  currentUserId: string;
}) {
  const [showActions, setShowActions] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyText = () => {
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  // Group reactions by emoji
  const reactionMap = message.reactions.reduce<
    Record<string, { count: number; mine: boolean; users: string[] }>
  >((acc, r) => {
    if (!acc[r.emoji]) acc[r.emoji] = { count: 0, mine: false, users: [] };
    acc[r.emoji]!.count++;
    acc[r.emoji]!.users.push(r.user.name);
    if (r.userId === currentUserId) acc[r.emoji]!.mine = true;
    return acc;
  }, {});

  return (
    <div
      className={cn(
        "group flex items-end gap-2",
        isMine ? "flex-row-reverse" : "flex-row",
        showAvatar ? "mt-3" : "mt-0.5",
      )}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => {
        setShowActions(false);
        setShowEmoji(false);
      }}
    >
      <div className={cn("w-8 shrink-0", isMine && "hidden")}>
        {showAvatar && !isMine && (
          <UserLink username={message.sender.username} className="no-underline">
            <UserAvatar
              src={message.sender.image}
              name={message.sender.name}
              size={32}
            />
          </UserLink>
        )}
      </div>

      <div
        className={cn(
          "flex max-w-[85%] min-w-0 flex-col gap-1 sm:max-w-[75%]",
          isMine && "items-end",
        )}
      >
        {showAvatar && !isMine && (
          <UserLink
            username={message.sender.username}
            className="text-muted-foreground ml-1 text-xs font-medium"
          >
            {message.sender.name}
          </UserLink>
        )}

        {/* Reply preview */}
        {message.replyTo && (
          <button
            type="button"
            onClick={() => onJumpToMessage(message.replyTo!.id)}
            className={cn(
              "border-primary bg-muted/60 hover:bg-muted focus-visible:ring-ring w-full max-w-full cursor-pointer rounded-md border-l-2 px-2.5 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
            )}
          >
            <p className="text-primary text-xs font-medium">
              {message.replyTo.sender.name}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {message.replyTo.content}
            </p>
          </button>
        )}

        <div
          className={cn("flex items-end gap-1.5", isMine && "flex-row-reverse")}
        >
          {/* Bubble */}
          <div
            className={cn(
              "min-w-0 overflow-hidden rounded-2xl",
              message.type === "IMAGE"
                ? "p-0"
                : "px-3 py-2 text-sm leading-relaxed",
              isMine
                ? "bg-primary text-primary-foreground rounded-br-sm"
                : "bg-muted text-foreground rounded-bl-sm",
            )}
          >
            {message.type === "IMAGE" ? (
              <>
                <button
                  type="button"
                  onClick={() => setLightbox(true)}
                  aria-label="View image"
                  className="group/img focus-visible:ring-ring relative block focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
                >
                  <Image
                    src={message.content}
                    alt="image"
                    width={280}
                    height={200}
                    className="max-w-full cursor-zoom-in object-cover sm:max-w-[280px]"
                    style={{ maxHeight: 200 }}
                  />
                  <div className="bg-foreground/0 group-hover/img:bg-foreground/20 absolute inset-0 flex items-center justify-center transition-colors">
                    <ZoomIn className="text-background size-5 opacity-0 transition-opacity group-hover/img:opacity-100" />
                  </div>
                </button>
                <Dialog open={lightbox} onOpenChange={setLightbox}>
                  <DialogContent className="p-2 sm:max-w-3xl">
                    <DialogTitle className="sr-only">Image</DialogTitle>
                    <Image
                      src={message.content}
                      alt="image"
                      width={1200}
                      height={800}
                      className="h-auto max-h-[85vh] w-full rounded-lg object-contain"
                    />
                  </DialogContent>
                </Dialog>
              </>
            ) : message.type === "FILE" ? (
              <a
                href={message.content}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "-mx-1 flex items-center gap-2 rounded-lg px-1 py-1 underline-offset-4 transition-colors hover:underline",
                )}
              >
                <FileIcon className="size-4 shrink-0" />
                <span className="max-w-[180px] truncate text-sm font-medium">
                  {(message.metadata as any)?.fileName ?? "File"}
                </span>
              </a>
            ) : (
              <p className="break-words whitespace-pre-wrap">
                {renderContent(message.content, isMine)}
              </p>
            )}
            <p
              className={cn(
                "mt-1 flex items-center justify-end gap-1 text-right text-xs leading-none tabular-nums",
                message.type === "IMAGE" ? "px-2.5 py-1.5" : "",
                isMine ? "text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {message.isPinned && <Pin className="size-3 shrink-0" />}
              {format(new Date(message.createdAt), "h:mm a")}
            </p>
          </div>

          {/* Action buttons */}
          {showActions && (
            <div
              className={cn(
                "flex items-center gap-0.5 self-center",
                isMine ? "flex-row-reverse" : "flex-row",
              )}
            >
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-8"
                  onClick={() => setShowEmoji((v) => !v)}
                  title="Add reaction"
                  aria-label="Add reaction"
                >
                  <Smile />
                </Button>
                {showEmoji && (
                  <div
                    className={cn(
                      "bg-popover absolute bottom-full z-10 mb-1 flex items-center gap-0.5 rounded-full border p-1 shadow-md",
                      isMine ? "right-0" : "left-0",
                    )}
                  >
                    {COMMON_EMOJIS.map((e) => (
                      <button
                        key={e}
                        type="button"
                        aria-label={`React with ${e}`}
                        className="hover:bg-accent focus-visible:ring-ring size-8 rounded-full text-base transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        onClick={() => {
                          onReact(e);
                          setShowEmoji(false);
                        }}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground size-8"
                onClick={() => onReply(message)}
                title="Reply"
                aria-label="Reply"
              >
                <CornerDownLeft />
              </Button>
              {message.type === "TEXT" && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-8"
                  onClick={handleCopyText}
                  title="Copy message"
                  aria-label="Copy message"
                >
                  {copied ? <CheckIcon className="text-success" /> : <Copy />}
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "text-muted-foreground size-8",
                  message.isPinned && "text-primary",
                )}
                onClick={onPin}
                title={message.isPinned ? "Unpin message" : "Pin message"}
                aria-label={message.isPinned ? "Unpin message" : "Pin message"}
              >
                {message.isPinned ? <PinOff /> : <Pin />}
              </Button>
              {isMine && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive size-8"
                  onClick={onDelete}
                  title="Delete message"
                  aria-label="Delete message"
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Reactions */}
        {Object.keys(reactionMap).length > 0 && (
          <div
            className={cn("flex flex-wrap gap-1 px-1", isMine && "justify-end")}
          >
            {Object.entries(reactionMap).map(([emoji, { count, mine }]) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(emoji)}
                aria-pressed={mine}
                className={cn(
                  "focus-visible:ring-ring flex h-6 items-center gap-1 rounded-full border px-2 text-xs tabular-nums transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  mine
                    ? "bg-primary/10 border-primary/30 text-primary"
                    : "bg-card border-border hover:bg-accent",
                )}
                title={reactionMap[emoji]?.users.join(", ")}
              >
                {emoji} {count > 1 && count}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DeletedMessage({
  message,
  isMine,
  showAvatar,
}: {
  message: Message;
  isMine: boolean;
  showAvatar: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-end gap-2",
        isMine ? "flex-row-reverse" : "flex-row",
        showAvatar ? "mt-3" : "mt-0.5",
      )}
    >
      <div className={cn("w-8 shrink-0", isMine && "hidden")} />
      <div
        className={cn(
          "flex max-w-[85%] flex-col gap-1 sm:max-w-[75%]",
          isMine && "items-end",
        )}
      >
        {showAvatar && !isMine && (
          <UserLink
            username={message.sender.username}
            className="text-muted-foreground ml-1 text-xs font-medium"
          >
            {message.sender.name}
          </UserLink>
        )}
        <div className="flex items-end gap-1.5">
          <div
            className={cn(
              "rounded-2xl border border-dashed px-3 py-2",
              isMine ? "rounded-br-sm" : "rounded-bl-sm",
            )}
          >
            <p className="text-muted-foreground text-sm italic">
              This message was deleted
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityMessage({ message }: { message: Message }) {
  const meta = (message.metadata as any) ?? {};
  let href: string | null = null;
  if (meta.event === "CLASS_CREATED" && meta.classId && meta.courseId) {
    href = `/courses/class?id=${meta.courseId}&classId=${meta.classId}`;
  } else if (meta.event === "ASSIGNMENT_CREATED" && meta.attachmentId) {
    href = `/assignments/detail?id=${meta.attachmentId}`;
  }

  return (
    <div className="flex justify-center py-2">
      {href ? (
        <Link
          href={href}
          className="bg-muted text-muted-foreground hover:text-foreground rounded-full px-3 py-1 text-xs underline-offset-4 transition-colors hover:underline"
        >
          {message.content}
        </Link>
      ) : (
        <span className="bg-muted text-muted-foreground rounded-full px-3 py-1 text-xs">
          {message.content}
        </span>
      )}
    </div>
  );
}

function DateDivider({ date }: { date: Date }) {
  const label = isToday(date)
    ? "Today"
    : isYesterday(date)
      ? "Yesterday"
      : format(date, "MMMM d, yyyy");

  return (
    <div className="flex items-center gap-3 py-3">
      <div className="bg-border h-px flex-1" />
      <span className="text-muted-foreground text-xs font-medium">{label}</span>
      <div className="bg-border h-px flex-1" />
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div className="space-y-4 py-2">
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className={cn(
            "flex items-end gap-2",
            i % 3 === 0 && "flex-row-reverse",
          )}
        >
          {i % 3 !== 0 && <Skeleton className="size-8 rounded-full" />}
          <div
            className={cn(
              "space-y-1.5",
              i % 3 === 0 && "flex flex-col items-end",
            )}
          >
            <Skeleton
              className={cn("h-10 rounded-2xl", i % 2 === 0 ? "w-48" : "w-32")}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
