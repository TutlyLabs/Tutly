"use client";

import dynamic from "next/dynamic";

import { NoticeSkeleton } from "@/components/notices/NoticeList";
import { useLook } from "@/lib/use-look";

import { TodayNotifications } from "./_components/TodayNotifications";

const Notices = dynamic(
  () => import("./_components/Notices").then((m) => m.Notices),
  { loading: () => <NoticeSkeleton rows={6} /> },
);

export default function NotificationsPage() {
  return useLook() === "new" ? <Notices /> : <TodayNotifications />;
}
