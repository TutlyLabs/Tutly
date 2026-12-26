"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, EllipsisVertical, Pencil, Play, Trash2 } from "lucide-react";

import { OfflineNote } from "@/components/plan/Notes";
import { useHeading } from "@/components/shell/heading";
import { ShareTracker } from "@/components/track/ShareTracker";
import { TrackerHead } from "@/components/track/TrackerHead";
import { monthWords } from "@/components/track/Squares";
import { paceWords, sizeWords } from "@/components/track/words";
import { editTrackerHref, TRACKERS } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { useNow } from "@/lib/planner/use-now";
import { removeTracker, restoreTracker } from "@/lib/planner/tracker-edits";
import type { Tracked } from "@/lib/planner/trackers";
import { isWhole, trackedOf } from "@/lib/planner/trackers";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState } from "@tutly/ui/empty-state";
import { toast } from "@tutly/ui/toast";
import { dayKeyOf } from "@tutly/utils/engagement";

import { CourseSkeleton } from "../../courses/_components/student/CourseSkeleton";
import { DailyTracker } from "./DailyTracker";
import { ListTracker } from "./ListTracker";

export default function TrackerPage() {
  useHeading("Trackers", TRACKERS);
  const id = useSearchParams().get("id");
  const { trackers, entries, isReady, isOffline } = usePlan();
  const now = useNow();
  const tracker = trackers.find((item) => item.id === id);
  if (!tracker) {
    return isReady ? (
      <EmptyState
        className="mx-auto max-w-3xl"
        thing="memo"
        title="This tracker is not here"
        action={
          <Button asChild>
            <Link href={TRACKERS}>All trackers</Link>
          </Button>
        }
      >
        It was deleted, or it belongs to somebody else.
      </EmptyState>
    ) : (
      <CourseSkeleton />
    );
  }
  const [tracked] = trackedOf([tracker], entries);
  if (!tracked) return null;
  const { kind, icon, title, createdAt } = tracker;
  const Body = kind === "LIST" ? ListTracker : DailyTracker;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <TrackerHead
        icon={icon}
        title={title}
        facts={[
          kind === "LIST" && sizeWords(tracker),
          !isWhole(tracked) && paceWords(tracker),
          kind !== "LIST" && `Since ${monthWords(dayKeyOf(createdAt))}`,
        ]}
      >
        {!isWhole(tracked) && <ShareTracker id={tracker.id} title={title} />}
        <MoreMenu tracked={tracked} />
      </TrackerHead>
      {isOffline && <OfflineNote />}
      <Body key={tracker.id} tracked={tracked} now={now} />
    </div>
  );
}

function MoreMenu({ tracked }: { tracked: Tracked }) {
  const router = useRouter();
  const { change } = usePlan();
  const { id, title, finishedAt } = tracked.tracker;
  const setAside = (at: Date | null) =>
    change({ trackers: [{ id, set: { finishedAt: at } }] });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label="More"
          className="max-md:size-11.5"
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={editTrackerHref(id)}>
            <Pencil />
            Edit
          </Link>
        </DropdownMenuItem>
        {!isWhole(tracked) &&
          (finishedAt ? (
            <DropdownMenuItem onSelect={() => setAside(null)}>
              <Play />
              Go on with it
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onSelect={() => {
                setAside(new Date());
                toast.done(`${title} is put aside`, {
                  undo: () => setAside(null),
                });
              }}
            >
              <Archive />
              Put aside
            </DropdownMenuItem>
          ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            change(removeTracker(tracked, new Date()));
            router.push(TRACKERS);
            toast.deleted(title, {
              undo: () => change(restoreTracker(tracked)),
            });
          }}
        >
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
