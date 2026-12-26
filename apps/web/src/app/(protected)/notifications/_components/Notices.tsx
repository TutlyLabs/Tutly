"use client";

import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { NoticeList } from "@/components/notices/NoticeList";
import {
  SETTINGS_PATH,
  useHasNoticeSettings,
} from "@/components/notices/use-notice-settings";
import { useNotices } from "@/components/notices/use-notices";
import { useHeading } from "@/components/shell/heading";
import { EmptyPage } from "@tutly/ui/empty-page";

export function Notices() {
  useHeading("Notifications", "/dashboard");
  const { user } = useAuthSession();
  const notices = useNotices();
  const hasSettings = useHasNoticeSettings();
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="sr-only">Notifications</h1>
      <div className="relative max-w-200">
        {hasSettings && (
          // On a phone it stands in the place of the bell.
          <Link
            href={SETTINGS_PATH}
            aria-label="Notification settings"
            className="text-muted-foreground hover:bg-soft hover:text-foreground absolute -top-1 -right-2 z-10 grid size-9 place-items-center rounded-full transition-colors duration-150 max-md:hidden"
          >
            <SlidersHorizontal className="size-4.5" aria-hidden />
          </Link>
        )}
        <NoticeList
          notices={notices}
          empty={
            <EmptyPage thing="speech" title="Nothing new">
              {user?.role === "STUDENT"
                ? "Marks, answers and new classes show here. The first one comes with your first class."
                : "Messages, mentions and answers show here."}
            </EmptyPage>
          }
        />
      </div>
    </div>
  );
}
