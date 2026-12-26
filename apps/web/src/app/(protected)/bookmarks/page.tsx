"use client";

import dynamic from "next/dynamic";

import { useLook } from "@/lib/use-look";

import { BookmarksSkeleton, OwnBookmarks } from "./_components/OwnBookmarks";

const Bookmarks = dynamic(() => import("./_components/Bookmarks"), {
  loading: () => <BookmarksSkeleton />,
});

export default function BookmarksPage() {
  return useLook() === "new" ? <OwnBookmarks /> : <Bookmarks />;
}
