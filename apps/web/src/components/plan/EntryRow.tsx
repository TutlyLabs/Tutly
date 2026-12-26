"use client";

import Link from "next/link";
import {
  CalendarDays,
  Check,
  CircleDashed,
  CircleDotDashed,
  GripVertical,
  Play,
  Radio,
  Timer,
} from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { taskOf } from "@/lib/focus/task";
import { useFocusActions } from "@/lib/focus/use-focus";
import type { Entry } from "@/lib/planner/entries";
import { isMovable } from "@/lib/planner/entries";
import type { WorkItem } from "@/lib/planner/types";
import { timeOfDay } from "@/lib/when";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import type { Drag } from "./use-drag";
import { singular, stepWords } from "@/components/track/words";
import { trackerHref } from "@/lib/planner/hrefs";
import { dayKeyOf } from "@tutly/utils/engagement";

import {
  actionOf,
  factsOf,
  hrefOf,
  shareOf,
  stepsDone,
  titleOf,
} from "./facts";
import { MovePopover } from "./MoveMenu";
import { Tick } from "./Tick";
import { dropEntry } from "./use-drag";
import { useRowTouch } from "./use-row-touch";
import { clockWords } from "./words";

export interface RowContext {
  now: Date;
  /** Ticks an own todo, or takes the tick back. */
  toggle: (entry: Entry) => void;
  /** For a student with more than one course. */
  showCourse?: boolean;
  /** After some time away: "Continue with class 47". */
  isBack?: boolean;
  /** The timer is on the page, and its button is the filled one. */
  hasTimer?: boolean;
  /** What the focus timer runs for. */
  running?: { forId: string; startedAt: Date };
}

function WorkMark({ work }: { work: WorkItem }) {
  if (work.kind === "WATCH") return <ClassMark number={work.classNumber} />;
  const Icon =
    work.kind === "LIVE"
      ? Radio
      : work.hasStarted
        ? CircleDotDashed
        : CircleDashed;
  return (
    <RowMark>
      <Icon aria-hidden />
    </RowMark>
  );
}

function WorkAction({
  work,
  title,
  now,
  isPrimary,
}: {
  work: WorkItem;
  title: string;
  now: Date;
  isPrimary?: boolean;
}) {
  const action = actionOf(work, now);
  if (!action) return null;
  return (
    <Button
      asChild
      variant={isPrimary ? "default" : "secondary"}
      className="max-md:h-9 max-md:px-4"
    >
      <Link href={hrefOf(work)} aria-label={`${action}: ${title}`}>
        {work.kind === "WATCH" && <Play className="fill-current" />}
        {action}
      </Link>
    </Button>
  );
}

/** After some time away: where one stopped, and no word about the time. */
function onwardOf({ work, tracked }: Entry, title: string) {
  if (work?.kind === "WATCH")
    return { title: `Continue with ${title.replace(/^Class/, "class")}` };
  if (tracked?.tracker.kind !== "LIST" || !tracked.next) return null;
  const { tracker, next } = tracked;
  const number = tracker.items.indexOf(next) + 1;
  return {
    title: `Continue with ${singular(tracker.unit) || "number"} ${number}`,
    facts: [next.title, tracker.title],
  };
}

const TOOL =
  "text-muted-foreground hover:bg-track hover:text-foreground data-[state=open]:bg-track data-[state=open]:text-foreground grid size-9.5 cursor-pointer place-items-center rounded-full transition-colors duration-150 [&_svg]:size-4.5";

/** One row of a list. An empty ring is one's own, a grey circle the course's. */
export function EntryRow({
  entry,
  context: { now, toggle, showCourse, isBack, hasTimer, running },
  isPrimary,
  isLeaving,
  drag,
  isWeek,
  dropLine,
  onOpen,
  onMove,
  onNudge,
}: {
  entry: Entry;
  context: RowContext;
  /** Only the first button of a list is filled. */
  isPrimary?: boolean;
  /** It was ticked a moment ago and still stands in its place. */
  isLeaving?: boolean;
  drag?: Drag;
  /** In a week, what has a time can go to another day as well. */
  isWeek?: boolean;
  /** A line where the lifted one would land. */
  dropLine?: "above" | "below" | null;
  onOpen?: () => void;
  /** On a phone, where the days come from the bottom. */
  onMove?: () => void;
  /** Up or down by one, with the arrow keys on the handle. */
  onNudge?: (by: -1 | 1) => void;
}) {
  const { id, todo, work, tracked, time, doneAt } = entry;
  const isDone = doneAt !== null;
  const canTick = !work && !entry.isAhead;
  const { start } = useFocusActions();
  const canMove = isMovable(entry) && !isLeaving;
  const canDrag = canMove && drag !== undefined && (isWeek || time === null);
  const title = titleOf(entry);
  const onward = isBack && !isDone ? onwardOf(entry, title) : null;
  const heading = onward?.title ?? title;
  const isRunning = running?.forId === id && !isDone;
  const facts = isRunning
    ? [
        entry.steps.length > 0 &&
          `${stepsDone(entry)} of ${entry.steps.length}`,
        `Running since ${timeOfDay(running.startedAt)}`,
      ].filter(Boolean)
    : (onward?.facts ?? factsOf(entry, now, { showCourse }));
  const when = isDone
    ? timeOfDay(doneAt)
    : time !== null
      ? clockWords(time)
      : null;

  const touch = useRowTouch({
    onRight: canTick ? () => toggle(entry) : undefined,
    onLeft: canMove ? onMove : undefined,
    onHold: canDrag
      ? (event) => {
          const row = touch.ref.current?.closest<HTMLElement>("[data-entry]");
          if (row) drag.lift(event, row, true);
        }
      : undefined,
  });

  const words = (
    <>
      <span
        className={cn(
          "text-item block decoration-1 max-md:line-clamp-3 md:truncate",
          (isDone || isLeaving) &&
            "text-muted-foreground font-medium transition-colors duration-200",
        )}
      >
        {heading}
      </span>
      {facts.length > 0 && (
        <Parts className="text-muted-foreground text-small">{facts}</Parts>
      )}
    </>
  );

  return (
    <li
      {...(canDrag && dropEntry(id))}
      className={cn(
        "group/row data-flying:bg-raised data-flying:shadow-float data-flying:rounded-item relative data-flying:list-none data-flying:border-0 data-flying:px-3",
        drag?.lifted?.id === id && "opacity-35",
        isLeaving &&
          "grid animate-[plan-leave_650ms_ease-in_forwards] grid-rows-[1fr] *:overflow-hidden",
      )}
    >
      {dropLine && (
        <span
          aria-hidden
          className={cn(
            "bg-foreground absolute inset-x-0 z-10 h-0.5 rounded-full",
            dropLine === "above" ? "-top-px" : "-bottom-px",
          )}
        />
      )}
      <span
        aria-hidden
        className="text-muted-foreground absolute inset-y-0 left-2 hidden items-center opacity-(--swipe) group-data-right/row:flex"
      >
        <Check className="size-6" />
      </span>
      <span
        aria-hidden
        className="text-muted-foreground absolute inset-y-0 right-2 hidden items-center opacity-(--swipe) group-data-left/row:flex"
      >
        <CalendarDays className="size-6" />
      </span>
      <div
        {...touch}
        className={cn(
          "relative isolate flex min-h-0 touch-pan-y items-center gap-3 transition-transform duration-200 select-none md:gap-3.5 md:select-auto",
          isDone ? "py-1.75" : "py-3.25",
          "before:bg-panel before:rounded-item before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:opacity-0 before:transition-opacity before:duration-150",
          isRunning && "before:opacity-100",
          !isDone &&
            !isLeaving &&
            "md:group-hover/row:before:opacity-100 md:has-[[data-state=open]]:before:opacity-100",
        )}
      >
        {work ? (
          isDone ? (
            <span className="grid size-10 shrink-0 place-items-center">
              <DoneMark />
            </span>
          ) : (
            <WorkMark work={work} />
          )
        ) : (
          <Tick
            isOn={isDone || !!isLeaving}
            share={shareOf(entry, now)}
            label={title}
            onChange={() => canTick && toggle(entry)}
          />
        )}
        {work || tracked ? (
          <Link
            href={work ? hrefOf(work) : trackerHref(tracked!.tracker.id)}
            draggable={false}
            className="min-w-0 flex-1 rounded-lg [-webkit-touch-callout:none]"
          >
            {words}
          </Link>
        ) : (
          <button
            type="button"
            disabled={!onOpen}
            aria-label={todo ? `Open ${title}` : undefined}
            onClick={onOpen}
            className="min-w-0 flex-1 rounded-lg text-left enabled:cursor-pointer"
          >
            {words}
          </button>
        )}
        {canMove && (
          <span className="hidden shrink-0 items-center md:group-focus-within/row:flex md:group-hover/row:flex md:has-[[data-state=open]]:flex">
            {!isRunning && (
              <button
                type="button"
                aria-label={`Focus on ${title}`}
                onClick={() => start(taskOf(entry, title), todo?.minutes)}
                className={TOOL}
              >
                <Timer aria-hidden />
              </button>
            )}
            <MovePopover entry={entry}>
              <button
                type="button"
                aria-label={`Move ${title} to another day`}
                className={TOOL}
              >
                <CalendarDays aria-hidden />
              </button>
            </MovePopover>
            {canDrag && (
              <button
                type="button"
                aria-label={`Drag ${title}. Arrow keys move it up and down`}
                className={cn(TOOL, "cursor-grab")}
                onPointerDown={drag.onPointerDown}
                onKeyDown={(event) => {
                  const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
                  if (!by || !onNudge) return;
                  event.preventDefault();
                  onNudge(by as -1 | 1);
                }}
              >
                <GripVertical aria-hidden />
              </button>
            )}
          </span>
        )}
        {work?.isNew && !isDone && (
          <Badge variant="secondary" className="bg-now text-on-now">
            New
          </Badge>
        )}
        {when && (
          <time className="text-muted-foreground shrink-0 text-[0.90625rem] max-md:text-[0.84375rem] md:mr-1.5">
            {when}
          </time>
        )}
        {work && !isDone && (
          <WorkAction
            work={work}
            title={title}
            now={now}
            isPrimary={isPrimary && !hasTimer}
          />
        )}
        {tracked && !isDone && !entry.isAhead && (
          <Button
            variant="secondary"
            aria-label={`${stepWords(tracked, dayKeyOf(now))}: ${title}`}
            onClick={() => toggle(entry)}
            className="max-md:h-9 max-md:px-4"
          >
            {stepWords(tracked, dayKeyOf(now))}
          </Button>
        )}
      </div>
    </li>
  );
}

const DoneMark = () => (
  <span className="bg-foreground text-background grid size-6.5 place-items-center rounded-full">
    <Check className="size-4" aria-hidden />
    <span className="sr-only">Done</span>
  </span>
);
