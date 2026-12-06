"use client";

import type { Notification, NotificationEvent } from "@tutly/db/browser";
import { api } from "@/trpc/react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  BookOpen,
  CheckCheck,
  ClipboardList,
  Eye,
  Filter,
  Mail,
  MailOpen,
  MessageSquare,
  RefreshCcw,
  Smartphone,
  Trophy,
  UserMinus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@tutly/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import type { SessionUser } from "@/lib/auth";
import { isNative } from "@/lib/native";
import day from "@tutly/utils/dayjs";
import { cn } from "@tutly/utils";
import { useNotifications } from "@/providers/notifications-provider";

interface NotificationLink {
  href: string;
  external?: boolean;
}

type NotificationEventTypes = keyof typeof NotificationEvent;

export interface causedObjects {
  courseId?: string;
  classId?: string;
  assignmentId?: string;
  doubtId?: string;
  groupId?: string;
}

export const NOTIFICATION_HREF_MAP: Record<
  NotificationEventTypes,
  (obj: causedObjects) => string
> = {
  CLASS_CREATED: (obj: causedObjects) => `/classes/${obj.classId}`,
  ASSIGNMENT_CREATED: (obj: causedObjects) =>
    `/assignments/detail?id=${obj.assignmentId}`,
  ASSIGNMENT_REVIEWED: (obj: causedObjects) =>
    `/assignments/detail?id=${obj.assignmentId}`,
  LEADERBOARD_UPDATED: (_obj: causedObjects) => `/leaderboard`,
  DOUBT_RESPONDED: (obj: causedObjects) => `/doubts/${obj.doubtId}`,
  ATTENDANCE_MISSED: (_obj: causedObjects) => `/attendance`,
  CUSTOM_MESSAGE: (_obj: causedObjects) => `/`,
  CHAT_MENTION: (obj: causedObjects) =>
    obj.groupId ? `/community?g=${obj.groupId}` : `/community`,
  DIRECT_MESSAGE: (obj: causedObjects) =>
    obj.groupId ? `/community?g=${obj.groupId}` : `/community`,
};

const DEFAULT_NOTIFICATION_CONFIG = {
  label: "Notification",
  icon: Bell,
  color: "text-muted-foreground",
  bgColor: "bg-muted",
  getLink: () => ({
    href: "#",
    external: false,
  }),
};

const NOTIFICATION_TYPES: Record<
  NotificationEventTypes,
  {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    getLink: (causedObjects: causedObjects) => NotificationLink;
  }
> = {
  CLASS_CREATED: {
    label: "Classes",
    icon: BookOpen,
    color: "text-info",
    bgColor: "bg-info/12",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.CLASS_CREATED(obj),
      external: true,
    }),
  },
  ASSIGNMENT_CREATED: {
    label: "Assignments",
    icon: ClipboardList,
    color: "text-warning",
    bgColor: "bg-warning/12",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.ASSIGNMENT_CREATED(obj),
      external: true,
    }),
  },
  ASSIGNMENT_REVIEWED: {
    label: "Reviews",
    icon: Eye,
    color: "text-success",
    bgColor: "bg-success/12",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.ASSIGNMENT_REVIEWED(obj),
      external: true,
    }),
  },
  LEADERBOARD_UPDATED: {
    label: "Leaderboard",
    icon: Trophy,
    color: "text-primary",
    bgColor: "bg-primary/10",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.LEADERBOARD_UPDATED(obj),
      external: true,
    }),
  },
  DOUBT_RESPONDED: {
    label: "Doubts",
    icon: MessageSquare,
    color: "text-primary",
    bgColor: "bg-primary/10",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.DOUBT_RESPONDED(obj),
      external: true,
    }),
  },
  ATTENDANCE_MISSED: {
    label: "Attendance",
    icon: UserMinus,
    color: "text-destructive",
    bgColor: "bg-destructive/12",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.ATTENDANCE_MISSED(obj),
      external: true,
    }),
  },
  CUSTOM_MESSAGE: {
    label: "Messages",
    icon: MessageSquare,
    color: "text-muted-foreground",
    bgColor: "bg-muted",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.CUSTOM_MESSAGE(obj),
      external: false,
    }),
  },
  CHAT_MENTION: {
    label: "Mentions",
    icon: MessageSquare,
    color: "text-primary",
    bgColor: "bg-primary/10",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.CHAT_MENTION(obj),
      external: false,
    }),
  },
  DIRECT_MESSAGE: {
    label: "Direct messages",
    icon: MessageSquare,
    color: "text-info",
    bgColor: "bg-info/12",
    getLink: (obj) => ({
      href: NOTIFICATION_HREF_MAP.DIRECT_MESSAGE(obj),
      external: false,
    }),
  },
};

const filterCategories = Object.entries(NOTIFICATION_TYPES).map(
  ([type, config]) => ({
    type,
    label: config.label,
  }),
);

function getNotificationLink(notification: Notification): string | null {
  const config =
    NOTIFICATION_TYPES[notification.eventType] || DEFAULT_NOTIFICATION_CONFIG;
  if (!config) return null;
  return config.getLink(notification.causedObjects as causedObjects).href;
}

function NotificationsCTA() {
  const [pushStatus, setPushStatus] = useState<
    "granted" | "denied" | "prompt" | "unsupported" | null
  >(null);
  const [busy, setBusy] = useState(false);
  const native = typeof window !== "undefined" && isNative();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!native) {
        if (typeof window !== "undefined" && "Notification" in window) {
          setPushStatus(window.Notification.permission as typeof pushStatus);
        } else {
          setPushStatus("unsupported");
        }
        return;
      }
      try {
        const { PushNotifications } = await import(
          "@capacitor/push-notifications"
        );
        const perm = await PushNotifications.checkPermissions();
        if (cancelled) return;
        if (perm.receive === "granted") setPushStatus("granted");
        else if (perm.receive === "denied") setPushStatus("denied");
        else setPushStatus("prompt");
      } catch {
        setPushStatus("unsupported");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [native]);

  if (pushStatus === "granted" || pushStatus === null) return null;

  if (!native) {
    return (
      <div className="bg-muted/50 mx-4 mt-3 flex items-start gap-3 rounded-lg border p-3">
        <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
          <Smartphone className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-foreground text-sm font-medium">
            Never miss a notification
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Install the Tutly app to get push notifications on your phone.
          </p>
        </div>
      </div>
    );
  }

  const handleEnable = async () => {
    setBusy(true);
    try {
      const { PushNotifications } = await import(
        "@capacitor/push-notifications"
      );
      const perm = await PushNotifications.checkPermissions();
      const status =
        perm.receive === "granted"
          ? "granted"
          : (await PushNotifications.requestPermissions()).receive;
      if (status === "granted") {
        await PushNotifications.register();
        setPushStatus("granted");
        toast.success("Notifications enabled");
      } else {
        setPushStatus("denied");
        toast.error("Notification permission denied");
      }
    } catch (err) {
      toast.error("Could not enable notifications");
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-muted/50 mx-4 mt-3 flex items-center gap-3 rounded-lg border p-3">
      <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
        <BellRing className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-foreground text-sm font-medium">
          Enable push notifications
        </p>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Get notified instantly about classes, assignments and doubts.
        </p>
      </div>
      {pushStatus === "denied" ? (
        <span className="text-muted-foreground max-w-24 text-right text-xs">
          Enable in device settings
        </span>
      ) : (
        <Button size="sm" onClick={handleEnable} disabled={busy}>
          Enable
        </Button>
      )}
    </div>
  );
}

interface NotificationsPanelProps {
  notifications: Notification[];
  unreadCount: number;
  isFetching: boolean;
  onRefetch: () => void;
  onToggleRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  selectedCategories: NotificationEventTypes[];
  setSelectedCategories: (cats: NotificationEventTypes[]) => void;
  onItemClick: (n: Notification) => void;
  contained?: boolean;
}

function NotificationsPanel({
  notifications,
  unreadCount,
  isFetching,
  onRefetch,
  onToggleRead,
  onMarkAllAsRead,
  selectedCategories,
  setSelectedCategories,
  onItemClick,
  contained = false,
}: NotificationsPanelProps) {
  const [activeTab, setActiveTab] = useState("all");
  const filteredNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          selectedCategories.length === 0 ||
          selectedCategories.includes(n.eventType),
      ),
    [notifications, selectedCategories],
  );

  return (
    <Tabs
      value={activeTab}
      onValueChange={setActiveTab}
      className={cn("flex h-full flex-col")}
    >
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread" className="gap-1.5">
            Unread
            {unreadCount > 0 && (
              <span className="bg-primary/10 text-primary flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs tabular-nums">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefetch}
            disabled={isFetching}
            aria-label="Refresh notifications"
            title="Refresh"
          >
            <RefreshCcw
              className={cn(isFetching ? "animate-spin" : undefined)}
            />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  selectedCategories.length > 0 && "bg-accent text-primary",
                )}
                aria-label="Filter notifications"
                title="Filter"
              >
                <Filter />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Filter by type</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {filterCategories.map(({ type, label }) => (
                <DropdownMenuCheckboxItem
                  key={type}
                  checked={selectedCategories.includes(
                    type as NotificationEventTypes,
                  )}
                  onCheckedChange={(checked) => {
                    setSelectedCategories(
                      checked
                        ? [
                            ...selectedCategories,
                            type as NotificationEventTypes,
                          ]
                        : selectedCategories.filter((t) => t !== type),
                    );
                  }}
                >
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <NotificationsCTA />

      {selectedCategories.length > 0 && (
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-b px-4 py-2">
          <div className="flex items-center gap-1.5">
            {selectedCategories.map((category) => (
              <div
                key={category}
                className="bg-primary/10 text-primary flex shrink-0 items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 text-xs font-medium"
              >
                {filterCategories.find((f) => f.type === category)?.label}
                <button
                  type="button"
                  className="hover:bg-primary/10 focus-visible:ring-ring grid size-5 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  onClick={() =>
                    setSelectedCategories(
                      selectedCategories.filter((t) => t !== category),
                    )
                  }
                  aria-label={`Remove filter ${category}`}
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground shrink-0"
            onClick={() => setSelectedCategories([])}
          >
            Clear all
          </Button>
        </div>
      )}

      {(["all", "unread"] as const).map((tab) => (
        <TabsContent
          key={tab}
          value={tab}
          className={cn(
            "m-0 flex flex-1 flex-col overflow-hidden",
            contained ? "" : "min-h-0",
          )}
        >
          <div className="flex-1 overflow-y-auto">
            <div className="divide-y">
              {filteredNotifications
                .filter((n) => (tab === "all" ? true : !n.readAt))
                .map((notification) => {
                  const config =
                    NOTIFICATION_TYPES[notification.eventType] ||
                    DEFAULT_NOTIFICATION_CONFIG;
                  return (
                    <div
                      key={notification.id}
                      className={cn(
                        "group hover:bg-muted/60 flex items-start gap-3 px-4 py-3 transition-colors",
                        getNotificationLink(notification) && "cursor-pointer",
                      )}
                      onClick={() => onItemClick(notification)}
                    >
                      <div
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-lg",
                          notification.readAt
                            ? "bg-muted text-muted-foreground"
                            : cn(config.bgColor, config.color),
                        )}
                      >
                        <config.icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p
                          className={cn(
                            "text-sm leading-snug break-words",
                            notification.readAt
                              ? "text-muted-foreground"
                              : "text-foreground font-medium",
                          )}
                        >
                          {notification.message}
                        </p>
                        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                          {!notification.readAt && (
                            <span
                              aria-hidden
                              className="bg-primary size-2 shrink-0 rounded-full"
                            />
                          )}
                          <span>{config.label}</span>
                          <span aria-hidden>·</span>
                          <span className="tabular-nums">
                            {day(notification.createdAt).fromNow()}
                          </span>
                        </p>
                      </div>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleRead(notification.id);
                              }}
                              className="text-muted-foreground shrink-0 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                              aria-label={
                                notification.readAt
                                  ? "Mark as unread"
                                  : "Mark as read"
                              }
                            >
                              {notification.readAt ? <MailOpen /> : <Mail />}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {notification.readAt
                              ? "Mark as unread"
                              : "Mark as read"}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  );
                })}
            </div>

            {filteredNotifications.filter((n) =>
              tab === "all" ? true : !n.readAt,
            ).length === 0 && (
              <EmptyState
                className="h-full min-h-56"
                icon={tab === "unread" ? <CheckCheck /> : <Bell />}
                title={
                  selectedCategories.length > 0
                    ? "Nothing in these categories"
                    : tab === "unread"
                      ? "You're all caught up"
                      : "No notifications yet"
                }
                description={
                  selectedCategories.length > 0
                    ? "Clear the filter to see all your notifications."
                    : tab === "unread"
                      ? "New notifications will show up here."
                      : "Updates about classes, assignments and doubts will show up here."
                }
                action={
                  selectedCategories.length > 0 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedCategories([])}
                    >
                      Clear filter
                    </Button>
                  ) : undefined
                }
              />
            )}
          </div>

          {unreadCount > 0 && (
            <div className="bg-background border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button
                variant="outline"
                className="w-full"
                onClick={onMarkAllAsRead}
              >
                <CheckCheck />
                Mark all as read
              </Button>
            </div>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

export default function Notifications({ user: _user }: { user: SessionUser }) {
  const router = useRouter();
  const { open, setOpen } = useNotifications();

  const {
    data: notifications = [],
    refetch: refetchNotifications,
    isFetching: isRefetchingNotifications,
  } = api.notifications.getNotifications.useQuery();
  const { mutate: toggleReadStatus } =
    api.notifications.toggleNotificationAsReadStatus.useMutation({
      onSuccess: () => {
        void refetchNotifications();
      },
      onError: () => {
        toast.error("Failed to update notification");
      },
    });
  const { mutate: markAllAsRead } =
    api.notifications.markAllNotificationsAsRead.useMutation({
      onSuccess: () => {
        void refetchNotifications();
      },
      onError: () => {
        toast.error("Failed to mark all as read");
      },
    });

  const unreadCount = useMemo(
    () => notifications.filter((n: Notification) => !n.readAt).length,
    [notifications],
  );

  const [selectedCategories, setSelectedCategories] = useState<
    NotificationEventTypes[]
  >([]);

  const handleNotificationClick = (notification: Notification) => {
    const notificationType =
      NOTIFICATION_TYPES[notification.eventType] || DEFAULT_NOTIFICATION_CONFIG;
    if (!notificationType) return;
    if (!notification.readAt) {
      toggleReadStatus({ id: notification.id });
    }

    if (notification.customLink) {
      window.open(notification.customLink, "_blank");
      return;
    }

    const link = notificationType.getLink(
      notification.causedObjects as causedObjects,
    );
    if (link) {
      if (link.external) {
        window.open(link.href, "_blank");
      } else {
        router.push(link.href);
      }
      setOpen(false);
    }
  };

  const trigger = (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground hover:text-foreground relative size-9"
      aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ""}`}
    >
      <Bell className="size-[18px]" />
      {unreadCount > 0 && (
        <span className="bg-primary text-primary-foreground ring-background absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums ring-2">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Button>
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b px-4 py-3 text-left">
          <SheetTitle className="text-base">Notifications</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col overflow-hidden">
          <NotificationsPanel
            notifications={notifications}
            unreadCount={unreadCount}
            isFetching={isRefetchingNotifications}
            onRefetch={() => void refetchNotifications()}
            onToggleRead={(id) => toggleReadStatus({ id })}
            onMarkAllAsRead={() => markAllAsRead()}
            selectedCategories={selectedCategories}
            setSelectedCategories={setSelectedCategories}
            onItemClick={handleNotificationClick}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
