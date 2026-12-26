"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Sounds } from "@/components/focus/Sounds";
import { TimerRing } from "@/components/focus/TimerRing";
import { factsOf, hrefOf, titleOf } from "@/components/plan/facts";
import { GrowingText } from "@/components/plan/GrowingText";
import { Steps } from "@/components/plan/Steps";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import type { Timer } from "@/lib/focus/timer";
import type { Entry } from "@/lib/planner/entries";
import { trackerHref } from "@/lib/planner/hrefs";
import type { Tracked } from "@/lib/planner/trackers";
import { goalOf } from "@/lib/planner/trackers";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { dayKeyOf } from "@tutly/utils/engagement";

const QUIET = "text-muted-foreground text-[0.90625rem] leading-normal";
const LINK = "flex items-center gap-1 rounded-md hover:underline";

function TrackerSide({ tracked, now }: { tracked: Tracked; now: Date }) {
  const { tracker, days, done } = tracked;
  const isList = tracker.kind === "LIST";
  const value = isList ? done : (days.get(dayKeyOf(now)) ?? 0);
  const goal = isList ? tracker.items.length : goalOf(tracker);
  if (tracker.kind === "DAILY" || !goal) return null;
  return (
    <p className="mt-1.5 flex items-center gap-3.5">
      <TimerRing size={52} width={6} share={value / goal} />
      <span className="leading-[1.35]">
        <b className="block font-semibold">
          {value} of {goal}
        </b>
        <span className="text-muted-foreground text-sm">
          {isList ? tracker.unit : `${tracker.unit} today`}
        </span>
      </span>
    </p>
  );
}

/** The todo with its steps, which can be ticked right here. */
function About({ entry, now }: { entry: Entry; now: Date }) {
  const { set } = usePlanActions();
  const { todo, work, tracked } = entry;
  const href = work ? hrefOf(work) : tracked && trackerHref(tracked.tracker.id);
  const title = titleOf(entry);
  return (
    <>
      <h2 className="text-base leading-[1.35] font-semibold tracking-[-0.015em]">
        {href ? (
          <Link href={href} className={LINK}>
            {title}
            <ChevronRight
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden
            />
          </Link>
        ) : (
          title
        )}
      </h2>
      {work && <Parts className={QUIET}>{factsOf(entry, now)}</Parts>}
      {tracked && <TrackerSide tracked={tracked} now={now} />}
      {todo && !work && (
        <>
          <Steps entry={entry} className="mt-1" />
          <GrowingText
            value={todo.note}
            aria-label="Note"
            placeholder="Add a note"
            maxLength={10_000}
            onText={(note) => set(todo.id, { note })}
            className={`mt-3 ${QUIET}`}
          />
        </>
      )}
    </>
  );
}

/** Beside the ring: what one works on, and the sound. */
export function Beside({
  timer,
  entry,
  now,
}: {
  timer: Timer | null;
  entry: Entry | undefined;
  now: Date;
}) {
  return (
    <Panel className="flex flex-col max-md:mt-7">
      {entry ? (
        <About entry={entry} now={now} />
      ) : (
        <>
          <h2 className="mb-1 text-base font-semibold tracking-[-0.015em]">
            How it works
          </h2>
          <p className={QUIET}>
            The timer keeps running while you use Tutly, on every page. A quiet
            sound tells you when it is over.
          </p>
        </>
      )}
      <Sounds isRunning={timer?.phase === "RUNS"} />
    </Panel>
  );
}
