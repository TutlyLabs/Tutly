"use client";

import Link from "next/link";
import {
  Bell,
  BellOff,
  BookOpen,
  ClipboardList,
  MessageSquare,
  Trophy,
  UserCheck,
  AlertCircle,
  CheckCheck,
  Check,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { UserAvatar } from "@/components/UserAvatar";
import { cn } from "@tutly/utils";
import { toast } from "sonner";

type NotificationEvent =
  | "CLASS_CREATED"
  | "ASSIGNMENT_CREATED"
  | "ASSIGNMENT_REVIEWED"
  | "LEADERBOARD_UPDATED"
  | "DOUBT_RESPONDED"
  | "ATTENDANCE_MISSED"
  | "CUSTOM_MESSAGE"
  | "CHAT_MENTION"
  | "DIRECT_MESSAGE";

const EVENT_META: Record<
  NotificationEvent,
  { icon: React.ElementType; label: string; color: string; bg: string }
> = {
  CLASS_CREATED: {
    icon: BookOpen,
    label: "New class",
    color: "text-info",
    bg: "bg-info/12",
  },
  ASSIGNMENT_CREATED: {
    icon: ClipboardList,
    label: "Assignment",
    color: "text-warning",
    bg: "bg-warning/12",
  },
  ASSIGNMENT_REVIEWED: {
    icon: CheckCheck,
    label: "Reviewed",
    color: "text-success",
    bg: "bg-success/12",
  },
  LEADERBOARD_UPDATED: {
    icon: Trophy,
    label: "Leaderboard",
    color: "text-primary",
    bg: "bg-primary/10",
  },
  DOUBT_RESPONDED: {
    icon: MessageSquare,
    label: "Doubt",
    color: "text-primary",
    bg: "bg-primary/10",
  },
  ATTENDANCE_MISSED: {
    icon: AlertCircle,
    label: "Attendance",
    color: "text-destructive",
    bg: "bg-destructive/12",
  },
  CUSTOM_MESSAGE: {
    icon: Bell,
    label: "Message",
    color: "text-muted-foreground",
    bg: "bg-muted",
  },
  CHAT_MENTION: {
    icon: MessageSquare,
    label: "Mention",
    color: "text-primary",
    bg: "bg-primary/10",
  },
  DIRECT_MESSAGE: {
    icon: MessageSquare,
    label: "Direct message",
    color: "text-info",
    bg: "bg-info/12",
  },
};

function getNotificationLink(n: {
  customLink?: string | null;
  eventType: string;
  causedObjects?: unknown;
}): string | null {
  if (n.customLink) return n.customLink;
  const obj = (n.causedObjects ?? {}) as Record<string, string>;
  switch (n.eventType as NotificationEvent) {
    case "CLASS_CREATED":
      if (obj.courseId && obj.classId)
        return `/courses/class?id=${obj.courseId}&classId=${obj.classId}`;
      return null;
    case "ASSIGNMENT_CREATED":
    case "ASSIGNMENT_REVIEWED":
      if (obj.assignmentId) return `/assignments/detail?id=${obj.assignmentId}`;
      return null;
    case "DOUBT_RESPONDED":
      if (obj.doubtId) return `/doubts/${obj.doubtId}`;
      return null;
    case "LEADERBOARD_UPDATED":
      return "/leaderboard";
    case "ATTENDANCE_MISSED":
      return "/schedule";
    case "CHAT_MENTION":
    case "DIRECT_MESSAGE":
      if (obj.groupId) return `/community?g=${obj.groupId}`;
      return "/community";
    default:
      return null;
  }
}

export default function NotificationsPage() {
  const utils = api.useUtils();
  const { data: notifications = [], isLoading } =
    api.notifications.getNotifications.useQuery();

  const toggle = api.notifications.toggleNotificationAsReadStatus.useMutation({
    onSuccess: () => void utils.notifications.getNotifications.invalidate(),
  });

  const markAll = api.notifications.markAllNotificationsAsRead.useMutation({
    onSuccess: () => {
      void utils.notifications.getNotifications.invalidate();
      toast.success("All notifications marked as read");
    },
  });

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifications"
        description={
          isLoading
            ? "Loading your notifications…"
            : unreadCount > 0
              ? `${unreadCount} unread of ${notifications.length}`
              : `${notifications.length} notification${notifications.length !== 1 ? "s" : ""}`
        }
        actions={
          unreadCount > 0 ? (
            <Button
              variant="outline"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending}
            >
              <Check />
              Mark all read
            </Button>
          ) : undefined
        }
      />

      {isLoading ? (
        <Card className="divide-y overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-start gap-3 p-4">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ))}
        </Card>
      ) : notifications.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BellOff />}
            title="You're all caught up"
            description="Updates about classes, assignments and doubts will show up here."
          />
        </Card>
      ) : (
        <Card className="divide-y overflow-hidden">
          {notifications.map((n) => {
            const meta =
              EVENT_META[n.eventType as NotificationEvent] ??
              EVENT_META.CUSTOM_MESSAGE;
            const Icon = meta.icon;
            const link = getNotificationLink(n);
            const isUnread = !n.readAt;
            const sender = (n as any).causedBy as {
              id: string;
              name: string;
              username: string;
              image: string | null;
            } | null;

            const content = (
              <div
                className={cn(
                  "flex items-start gap-3 p-4 transition-colors",
                  link && "hover:bg-muted/60 cursor-pointer",
                )}
                onClick={() => {
                  if (isUnread) toggle.mutate({ id: n.id });
                }}
              >
                <div
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg",
                    isUnread
                      ? cn(meta.bg, meta.color)
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  {sender && (
                    <div className="flex items-center gap-1.5">
                      <UserAvatar
                        src={sender.image}
                        name={sender.name}
                        size={16}
                      />
                      <Link
                        href={`/u/${sender.username}`}
                        className="text-muted-foreground truncate text-xs font-medium underline-offset-4 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {sender.name}
                      </Link>
                    </div>
                  )}
                  <p
                    className={cn(
                      "text-sm leading-snug break-words",
                      isUnread
                        ? "text-foreground font-medium"
                        : "text-muted-foreground",
                    )}
                  >
                    {n.message ?? meta.label}
                  </p>
                  <p className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-xs">
                    <span>{meta.label}</span>
                    <span aria-hidden>·</span>
                    <span className="tabular-nums">
                      {formatDistanceToNow(new Date(n.createdAt), {
                        addSuffix: true,
                      })}
                    </span>
                  </p>
                </div>

                {isUnread && (
                  <span
                    className="bg-primary mt-1.5 size-2 shrink-0 rounded-full"
                    aria-label="Unread"
                  />
                )}
              </div>
            );

            return (
              <div key={n.id}>
                {link ? (
                  <Link
                    href={link}
                    className="focus-visible:ring-ring block focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
                  >
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
