import { ClipboardList, MessageCircle } from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { classHref } from "@/components/learn/ClassRow";
import type { RouterOutputs } from "@/trpc/react";
import { RowMark } from "@tutly/ui/row";
import { classTitle } from "@tutly/utils/titles";

type Bookmark = RouterOutputs["bookmarks"]["listBookmarks"]["items"][number];

export type Saved = Pick<Bookmark, "category" | "objectId" | "place">;

/** The class, assignment or question that somebody saved something about. */
export function placeWords({ category, place }: Saved) {
  if (!place) return "Not in your courses any more";
  return category === "CLASS" ? classTitle(place.title) : place.title;
}

export function placeHref({ category, objectId, place }: Saved, tab?: string) {
  if (!place) return null;
  if (category === "ASSIGNMENT") return `/assignments/detail?id=${objectId}`;
  if (category === "DOUBT") return `/doubts/${objectId}`;
  if (category !== "CLASS") return null;
  const href = classHref(place.course.id, objectId);
  return tab ? `${href}&tab=${tab}` : href;
}

export function PlaceMark({ category, place }: Saved) {
  if (category === "CLASS" || !place)
    return <ClassMark number={place?.number ?? null} />;
  const Icon = category === "ASSIGNMENT" ? ClipboardList : MessageCircle;
  return (
    <RowMark>
      <Icon aria-hidden />
    </RowMark>
  );
}
