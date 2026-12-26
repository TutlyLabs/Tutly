"use client";

import { useState } from "react";
import { Settings2 } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { NoticeList } from "@/components/notices/NoticeList";
import { useNotices, useUnread } from "@/components/notices/use-notices";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { EmptyPage } from "@tutly/ui/empty-page";
import { EmptyState } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { SectionAction } from "@tutly/ui/section";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";

import { Choices, ChoicesNote, useChoices } from "./Choices";
import { PhonePermission } from "./PhonePermission";

export function Notices() {
  const [tab, setTab] = useState<"all" | "unread">("all");
  const { data: choices } = useChoices();
  const hasChoices = Boolean(choices?.events.length);
  return (
    <div className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0">
        {/* The top bar says it on a desktop. */}
        <h1 className="text-title mb-3 md:sr-only">Notifications</h1>
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as typeof tab)}
        >
          <Bar hasChoices={hasChoices} />
        </Tabs>
        <List key={tab} unreadOnly={tab === "unread"} />
      </div>
      <aside className="space-y-4 max-lg:hidden">
        <PhonePermission />
        {hasChoices && (
          <Panel title="Tell me about">
            <Choices />
            <ChoicesNote className="mt-3" />
          </Panel>
        )}
      </aside>
    </div>
  );
}

function Bar({ hasChoices }: { hasChoices: boolean }) {
  const unread = useUnread();
  return (
    <div className="flex items-center justify-between gap-2">
      <TabsList>
        <TabsTrigger value="all">All</TabsTrigger>
        <TabsTrigger value="unread">
          Unread
          {unread > 0 && (
            <span className="ml-1.5 font-normal opacity-70">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </TabsTrigger>
      </TabsList>
      {hasChoices && (
        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant="secondary"
              size="icon"
              aria-label="What you are told about"
              className="lg:hidden"
            >
              <Settings2 />
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Tell me about</DialogTitle>
              <DialogDescription asChild>
                <ChoicesNote />
              </DialogDescription>
            </DialogHeader>
            <Choices />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function List({ unreadOnly }: { unreadOnly: boolean }) {
  const { user } = useAuthSession();
  const notices = useNotices(unreadOnly);
  const hasNew = notices.items.some((item) => item.unread);
  return (
    <div className="relative">
      <div className="mt-4 lg:hidden">
        <PhonePermission />
      </div>
      {hasNew && (
        <SectionAction
          className="!absolute top-1 right-0 z-10"
          onClick={notices.markAll}
        >
          Mark all as read
        </SectionAction>
      )}
      <NoticeList
        notices={notices}
        empty={
          unreadOnly ? (
            <EmptyState
              thing="party"
              title="You have seen everything"
              className="mt-6"
            >
              New things show here first.
            </EmptyState>
          ) : (
            <EmptyPage thing="speech" title="Nothing yet">
              {user?.role === "STUDENT"
                ? "New classes, marks and messages show here. The first one comes with your first class."
                : "Messages and mentions show here."}
            </EmptyPage>
          )
        }
      />
    </div>
  );
}
