"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import type { RowContext } from "@/components/plan/EntryRow";
import { OfflineNote, OnlyYou } from "@/components/plan/Notes";
import { entriesOf, laterOf } from "@/lib/planner/entries";
import { useCourseWork, usePlan } from "@/lib/planner/PlannerProvider";
import { useNow } from "@/lib/planner/use-now";
import { sharedHref } from "@/lib/planner/hrefs";
import { takeInvite } from "@/lib/planner/invite";
import { trackedOf } from "@/lib/planner/trackers";
import { LoadError } from "@tutly/ui/empty-state";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";
import { dayKeyOf } from "@tutly/utils/engagement";

import { LaterView } from "./LaterView";
import type { Opened } from "./OpenEntry";
import { OpenEntry } from "./OpenEntry";
import { SidePanels } from "./SidePanels";
import { TodayPageSkeleton } from "./TodayPageSkeleton";
import { TodayView } from "./TodayView";
import { useLeaving } from "./use-list";
import { useOfflineHome } from "./use-offline-home";
import { useWeek, WeekNav, WeekView } from "./WeekView";

const VIEWS = ["today", "week", "later"] as const;
type View = (typeof VIEWS)[number];

/** The view stands in the address, so that "back" returns to it. */
function useView() {
  const asked = useSearchParams().get("view");
  const [view, setView] = useState<View>(
    VIEWS.find((name) => name === asked) ?? "today",
  );
  return [
    view,
    (next: View) => {
      setView(next);
      const query = next === "today" ? "" : `?view=${next}`;
      window.history.replaceState(null, "", window.location.pathname + query);
    },
  ] as const;
}

/** The list that somebody wanted before signing in. */
function useInvite() {
  const router = useRouter();
  useEffect(() => {
    const key = takeInvite();
    if (key) router.replace(sharedHref(key));
  }, [router]);
}

/** The home of a student: what the courses ask for, and own todos. */
export default function TodayPage() {
  useOfflineHome();
  useInvite();
  const { user } = useAuthSession();
  const [view, setView] = useView();
  const now = useNow();
  const { todos, trackers, entries: records, isReady, isOffline } = usePlan();
  const { work, isFailed, retry } = useCourseWork();
  const { leaving, toggle } = useLeaving();
  const [opened, setOpened] = useState<Opened | null>(null);
  const week = useWeek(now);

  const today = dayKeyOf(now);
  const tracked = useMemo(
    () => trackedOf(trackers, records),
    [trackers, records],
  );
  const entries = useMemo(
    () => entriesOf(todos, work?.items ?? [], tracked, today),
    [todos, work, tracked, today],
  );
  const courses = new Set(work?.items.map(({ course }) => course.id));
  const context: RowContext = {
    now,
    toggle,
    showCourse: courses.size > 1,
    isBack: work?.isBack,
  };
  const isWaiting = !isOffline && (!isReady || (!work && !isFailed));
  // One's own rows are there at once, the rest follows.
  if (isWaiting && todos.length === 0) return <TodayPageSkeleton />;
  const later = laterOf(entries).length;

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <div
        className={cn(
          view !== "week" &&
            "grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]",
        )}
      >
        <div className="min-w-0">
          <div className="mb-4.5 flex items-center justify-between gap-4 max-md:mb-0">
            <TabRow
              label="Which todos"
              tabs={[
                { name: "today", label: "Today" },
                { name: "week", label: "Week" },
                { name: "later", label: "Later", count: later || undefined },
              ]}
              value={view}
              onChange={setView}
            />
            {view === "week" && <WeekNav week={week} />}
          </div>
          {isOffline && view === "week" && <OfflineNote />}
          {view === "today" && (
            <TodayView
              entries={entries}
              work={work}
              context={context}
              leaving={leaving}
              hasPicture={!!user?.image}
              isWaiting={isWaiting}
              isOffline={isOffline}
            />
          )}
          {view === "week" && (
            <WeekView
              week={week}
              entries={entries}
              work={work}
              context={context}
              onOpen={setOpened}
            />
          )}
          {view === "later" && (
            <LaterView
              entries={entries}
              context={context}
              leaving={leaving}
              isOffline={isOffline}
            />
          )}
          {isFailed && !work && !isOffline && (
            <LoadError onRetry={retry} className="mt-6" />
          )}
          <OnlyYou />
        </div>
        {view !== "week" && <SidePanels work={work} tracked={tracked} />}
      </div>
      <OpenEntry
        opened={opened}
        entries={entries}
        toggle={toggle}
        onOpen={setOpened}
        onClose={() => setOpened(null)}
      />
    </div>
  );
}
