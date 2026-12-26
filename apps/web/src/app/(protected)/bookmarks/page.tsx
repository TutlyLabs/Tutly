"use client";

import dynamic from "next/dynamic";

import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";

const Bookmarks = dynamic(() => import("./_components/Bookmarks"));

export default function BookmarksPage() {
  return useLook() === "new" ? (
    <Navigate to="/saved?tab=bookmarks" />
  ) : (
    <Bookmarks />
  );
}
