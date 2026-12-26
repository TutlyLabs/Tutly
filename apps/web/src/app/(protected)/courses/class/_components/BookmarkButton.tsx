"use client";

import { Bookmark } from "lucide-react";

import { ROUND } from "@/components/shell/TopBar";
import type { SessionUser } from "@/lib/auth";
import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

interface Bookmarked {
  user: Pick<SessionUser, "id">;
  classId: string;
  courseId: string;
}

export function useBookmark({ user, classId, courseId }: Bookmarked) {
  const utils = api.useUtils();
  const { data } = api.bookmarks.getBookmark.useQuery({
    userId: user.id,
    objectId: classId,
  });
  const { mutate, isPending } = api.bookmarks.toggleBookmark.useMutation({
    onError: () => toast.failed("save the bookmark"),
    onSettled: () => utils.bookmarks.invalidate(),
  });
  return {
    isMarked: isPending ? !data : !!data,
    isPending,
    toggle: () =>
      mutate({
        objectId: classId,
        category: "CLASS",
        causedObjects: { classId, courseId },
      }),
  };
}

export function BookmarkButton(props: Bookmarked) {
  const { isMarked, isPending, toggle } = useBookmark(props);
  return (
    <button
      type="button"
      aria-pressed={isMarked}
      aria-label="Bookmark"
      disabled={isPending}
      onClick={toggle}
      className={ROUND}
    >
      <Bookmark
        aria-hidden
        className={cn("size-4.75", isMarked && "fill-current")}
      />
    </button>
  );
}
