"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Plus } from "lucide-react";

import { OfflineNote } from "@/components/plan/Notes";
import { trackerIcon } from "@/components/track/icons";
import { KindCards } from "@/components/track/KindCards";
import { ReadyMadeRows } from "@/components/track/ReadyMadeRows";
import { SevenDays } from "@/components/track/Squares";
import { rowFacts, stepOf, stepWords } from "@/components/track/words";
import { NEW_TRACKER, trackerHref } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { useNow } from "@/lib/planner/use-now";
import { advance } from "@/lib/planner/tracker-edits";
import type { Tracked } from "@/lib/planner/trackers";
import {
  forecastOf,
  isDoneOn,
  isEnded,
  trackedOf,
} from "@/lib/planner/trackers";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { TabRow } from "@tutly/ui/tab-row";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import { RowsSkeleton } from "../../courses/_components/student/CourseSkeleton";

export default function TrackersPage() {
  const router = useRouter();
  const { trackers, entries, isReady, isOffline } = usePlan();
  const tracked = useMemo(
    () => trackedOf(trackers, entries),
    [trackers, entries],
  );
  const [tab, setTab] = useState<"running" | "ended">("running");
  if (!isReady && tracked.length === 0) {
    return (
      <div className="mx-auto max-w-[73.5rem]" aria-busy>
        <RowsSkeleton rows={4} />
      </div>
    );
  }
  const ended = tracked.filter(isEnded);
  const running = tracked.filter((item) => !isEnded(item));
  const shown = tab === "running" ? running : ended;

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="text-title mb-3 md:sr-only">Trackers</h1>
      {tracked.length === 0 ? (
        <Section title="What do you want to keep up with?" className="mt-0">
          <KindCards
            onChoose={(kind) => router.push(`${NEW_TRACKER}?kind=${kind}`)}
          />
        </Section>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <TabRow
              label="Which trackers"
              tabs={[
                { name: "running", label: "Running", count: running.length },
                {
                  name: "ended",
                  label: "Finished",
                  count: ended.length || undefined,
                },
              ]}
              value={tab}
              onChange={setTab}
            />
            <Button
              asChild
              variant="secondary"
              className="max-md:h-9 max-md:px-3"
            >
              <Link href={NEW_TRACKER}>
                <Plus />
                New tracker
              </Link>
            </Button>
          </div>
          {shown.length > 0 ? (
            <Rows className="mt-3">
              {shown.map((item, index) => (
                <TrackerRow
                  key={item.tracker.id}
                  tracked={item}
                  isPrimary={index === 0 && tab === "running"}
                />
              ))}
            </Rows>
          ) : (
            <EmptyState thing="hourglass" title="Nothing here" className="mt-4">
              {tab === "running"
                ? "Take a ready-made one, or make your own."
                : "What you have finished or put aside stands here."}
            </EmptyState>
          )}
        </>
      )}
      {isOffline && <OfflineNote />}
      <Section title="Ready-made">
        <ReadyMadeRows />
        <p className="text-muted-foreground text-small mt-3">
          A list is a starting point. Compare it with your own syllabus, and
          change what is different.
        </p>
      </Section>
      <p className="text-muted-foreground mt-6.5 flex items-start gap-1.75 text-[0.84375rem]">
        <Lock className="mt-0.5 size-3.75 shrink-0" aria-hidden />
        Only you see your trackers. A link gives friends the list, never your
        progress.
      </p>
    </div>
  );
}

const LAST_DAYS = 7;

function TrackerRow({
  tracked,
  isPrimary,
}: {
  tracked: Tracked;
  isPrimary: boolean;
}) {
  const { change } = usePlan();
  const now = useNow();
  const today = dayKeyOf(now);
  const { tracker, done } = tracked;
  const { id, title, icon, kind, items } = tracker;
  const isList = kind === "LIST";
  const hasEnded = isEnded(tracked);
  const activeDays = Array.from({ length: LAST_DAYS }, (_, index) =>
    addDays(today, -index),
  ).filter((day) => tracked.days.has(day)).length;
  const isTicked = kind === "DAILY" && isDoneOn(tracked, today);
  return (
    <Row
      className="max-md:grid max-md:grid-cols-[2.5rem_minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1"
      lead={<RowMark>{trackerIcon(icon)}</RowMark>}
      title={
        <Link
          href={trackerHref(id)}
          className="rounded-md hover:underline max-md:line-clamp-2 max-md:whitespace-normal"
        >
          {title}
        </Link>
      }
      facts={rowFacts(tracked, forecastOf(tracked, today))}
    >
      <div className="max-md:order-last max-md:col-span-2 max-md:col-start-2 max-md:mt-2 md:mr-4 md:w-58">
        <p className="text-small mb-1.75">
          <b className="font-semibold">{isList ? done : activeDays}</b>
          <span className="text-muted-foreground">
            {isList ? ` of ${items.length}` : ` of the last ${LAST_DAYS} days`}
          </span>
        </p>
        {isList ? (
          <Progress value={done} max={items.length} label={title} />
        ) : (
          <SevenDays tracked={tracked} today={today} />
        )}
      </div>
      {hasEnded || isList || isTicked ? (
        <Button
          asChild
          variant={isPrimary ? "default" : "secondary"}
          className="max-md:h-9 max-md:px-4 md:min-w-31"
        >
          <Link
            href={trackerHref(id)}
            aria-label={`${hasEnded || isTicked ? "Open" : "Continue"} ${title}`}
          >
            {hasEnded || isTicked ? "Open" : "Continue"}
          </Link>
        </Button>
      ) : (
        <Button
          variant={isPrimary ? "default" : "secondary"}
          className="max-md:h-9 max-md:px-4 md:min-w-31"
          aria-label={`${stepWords(tracked, today)}: ${title}`}
          onClick={() =>
            change(advance(tracked, stepOf(tracked, today), new Date()))
          }
        >
          {stepWords(tracked, today)}
        </Button>
      )}
    </Row>
  );
}
