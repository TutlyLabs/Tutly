"use client";

import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";

import { NoticeSettings } from "../_components/NoticeSettings";

export default function NotificationSettingsPage() {
  if (useLook() === "new") return <NoticeSettings />;
  return <Navigate to="/notifications" />;
}
