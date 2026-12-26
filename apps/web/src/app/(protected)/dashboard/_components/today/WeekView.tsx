"use client";

import { useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  Radio,
} from "lucide-react";

import { useAddTodo } from "@/components/plan/AddTodo";
import type { RowContext } from "@/components/plan/EntryRow";
import { EntryRow } from "@/components/plan/EntryRow";
import { factsOf, titleOf } from "@/components/plan/facts";
import type { Drag, Spot } from "@/components/plan/use-drag";
import { dropEntry, dropList, useDrag } from "@/components/plan/use-drag";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import { clockWords, dateWords, instantOf } from "@/components/plan/words";
import type { Entry } from "@/lib/planner/entries";
import { isMovable, laterOf, listOf } from "@/lib/planner/entries";
import type { CourseWork } from "@/lib/planner/types";
import { capital, dayMonthWords, dayName, weekdayName } from "@/lib/when";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import {
  addDays,
  dayKeyOf,
  daysOfWeek,
  weekKeyOf,
} from "@tutly/utils/engagement";

import { HolidayRow } from "./HolidayRow";
import type { Opened } from "./OpenEntry";

/** The weeks that `planner.courseWork` knows. */
const REACH = 4;

interface DayPlan {
  day: DayKey;
  entries: Entry[];
  holidays: string[];
}

/** "21 to 27 December", or both months when there are two. */
function weekWords(first: DayKey, last: DayKey) {
  const isSameMonth = first.slice(0, 7) === last.slice(0, 7);
  const from = isSameMonth
    ? String(Number(first.slice(8)))
    : dayMonthWords(instantOf(first));
  return `${from} to ${dayMonthWords(instantOf(last))}`;
}

export function useWeek(now: Date) {
  const [offset, setOffset] = useState(0);
  const days = daysOfWeek(addDays(weekKeyOf(now), offset * 7));
  return {
    days,
    words: weekWords(days[0]!, days[6]!),
    earlier: offset > -REACH ? () => setOffset(offset - 1) : undefined,
    later: offset < REACH ? () => setOffset(offset + 1) : undefined,
  };
}
export type Week = ReturnType<typeof useWeek>;

const ARROW =
  "bg-soft relative grid size-10.5 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-0.5 hover:bg-(--quiet-hover) disabled:cursor-default disabled:opacity-40 [&_svg]:size-4.5";

/** Beside the tabs of a desktop. */
export function WeekNav({ week }: { week: Week }) {
  return (
    <div className="-my-1 flex items-center gap-3 max-md:hidden">
      <button
        type="button"
        aria-label="Earlier week"
        disabled={!week.earlier}
        onClick={week.earlier}
        className={ARROW}
      >
        <ChevronLeft />
      </button>
      <b aria-live="polite" className="font-semibold">
        {week.words}
      </b>
      <button
        type="button"
        aria-label="Later week"
        disabled={!week.later}
        onClick={week.later}
        className={ARROW}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

export function WeekView({
  week,
  entries,
  work,
  context,
  onOpen,
}: {
  week: Week;
  entries: readonly Entry[];
  work: CourseWork | undefined;
  context: RowContext;
  onOpen: (opened: Opened) => void;
}) {
  const { now } = context;
  const { place } = usePlanActions();
  const later = laterOf(entries);
  const plans = week.days.map(
    (day): DayPlan => ({
      day,
      entries: listOf(entries, day, now),
      holidays:
        work?.holidays
          .filter(({ from, to }) => from <= day && day <= to)
          .map(({ name }) => name) ?? [],
    }),
  );
  const drag = useDrag((id: string, { day, index }: Spot) => {
    const entry = entries.find((item) => item.id === id);
    const list = day ? plans.find((plan) => plan.day === day)?.entries : later;
    if (!entry || !list) return;
    const others = list.filter((item) => isMovable(item) && item.id !== id);
    place(entry, others, index, day);
  });

  return (
    <div className="@container">
      <div className="hidden @4xl:block">
        <Columns plans={plans} context={context} drag={drag} onOpen={onOpen} />
        <Section
          title="Later"
          aside={
            later.length > 0 && (
              <span className="text-muted-foreground text-small">
                Drag one to a day
              </span>
            )
          }
        >
          <ul
            {...dropList(null)}
            data-grid=""
            className={cn(
              "rounded-item grid min-h-13 grid-cols-3 gap-2 @6xl:grid-cols-4",
              isOver(drag, null) && "ring-panel bg-panel ring-6",
            )}
          >
            <Cards
              entries={later}
              day={null}
              context={context}
              drag={drag}
              onOpen={onOpen}
            />
            {later.length === 0 && !isOver(drag, null) && (
              <li className="text-muted-foreground text-small col-span-full self-center">
                What has no day yet waits here.
              </li>
            )}
          </ul>
        </Section>
      </div>
      <div className="@4xl:hidden">
        <Strip week={week} plans={plans} now={now} />
        <Agenda plans={plans} context={context} drag={drag} onOpen={onOpen} />
      </div>
    </div>
  );
}

const isOver = ({ lifted }: Drag, day: DayKey | null) =>
  !!lifted?.spot && lifted.spot.day === day;

interface ListProps {
  context: RowContext;
  drag: Drag;
  onOpen: (opened: Opened) => void;
}

function Columns({ plans, ...props }: ListProps & { plans: DayPlan[] }) {
  const addTodo = useAddTodo();
  const today = dayKeyOf(props.context.now);
  return (
    <div className="mt-6 grid grid-cols-7 gap-3">
      {plans.map(({ day, entries, holidays }) => {
        const isPast = day < today;
        return (
          <section
            key={day}
            aria-label={dateWords(day)}
            {...(!isPast && dropList(day))}
            className={cn(
              "min-h-105 min-w-0 rounded-[0.8125rem]",
              isOver(props.drag, day) &&
                "bg-panel ring-panel [&_[data-card]]:bg-track ring-6",
            )}
          >
            <h2
              className={cn(
                "flex items-center gap-2.25 pb-3.5 text-[0.90625rem] font-semibold",
                isPast && "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "grid size-8.5 shrink-0 place-items-center rounded-full text-[0.9375rem]",
                  day === today
                    ? "bg-primary text-primary-foreground"
                    : "bg-soft",
                )}
              >
                {Number(day.slice(8))}
              </span>
              <span className="truncate">{weekdayName(instantOf(day))}</span>
            </h2>
            <ul className="grid gap-1.5">
              {holidays.map((name) => (
                <li
                  key={name}
                  className="ring-line rounded-[0.8125rem] p-2.5 text-sm leading-[1.35] ring-1 ring-inset"
                >
                  <b className="font-[550]">{name}</b>
                  <span className="text-muted-foreground mt-0.5 block text-[0.8125rem]">
                    College closed
                  </span>
                </li>
              ))}
              <Cards entries={entries} day={day} {...props} />
              {!isPast && (
                <li>
                  <button
                    type="button"
                    aria-label={`Add a todo on ${weekdayName(instantOf(day))}`}
                    onClick={() => addTodo?.(day)}
                    className="text-muted-foreground hover:text-foreground flex w-full cursor-pointer items-center gap-1.75 rounded-lg px-2.75 py-1.75 text-sm transition-colors duration-150"
                  >
                    <Plus className="size-3.75" aria-hidden />
                    Add
                  </button>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const DropPlace = () => (
  <li
    aria-hidden
    className="ring-foreground h-13 rounded-[0.8125rem] ring-2 ring-inset"
  />
);

function Cards({
  entries,
  day,
  drag,
  ...props
}: ListProps & { entries: readonly Entry[]; day: DayKey | null }) {
  const spot = isOver(drag, day) ? drag.lifted?.spot : null;
  const others = entries.filter(
    (entry) => isMovable(entry) && entry.id !== drag.lifted?.id,
  );
  return (
    <>
      {entries.map((entry) => (
        <Card
          key={entry.id}
          entry={entry}
          drag={drag}
          isLater={day === null}
          isDropBefore={!!spot && others[spot.index]?.id === entry.id}
          {...props}
        />
      ))}
      {spot && spot.index >= others.length && <DropPlace />}
    </>
  );
}

function CardMark({ entry: { work } }: { entry: Entry }) {
  if (!work) return null;
  const { kind, classNumber } = work;
  return (
    <span className="bg-track text-nav -mx-0.5 -mt-0.5 grid size-5.5 shrink-0 place-items-center rounded-full text-[0.65625rem] font-bold [&_svg]:size-3.25">
      {kind === "WATCH" && classNumber !== null ? (
        classNumber
      ) : kind === "LIVE" ? (
        <Radio aria-hidden />
      ) : (
        <ClipboardList aria-hidden />
      )}
    </span>
  );
}

function Card({
  entry,
  context: { now, toggle },
  drag,
  isLater,
  isDropBefore,
  onOpen,
}: ListProps & {
  entry: Entry;
  isLater: boolean;
  isDropBefore: boolean;
}) {
  const { id, work, tracked, time, doneAt, isAhead } = entry;
  const title = titleOf(entry);
  const isDone = doneAt !== null;
  const canMove = isMovable(entry);
  const [fact] = factsOf(entry, now, { short: true });
  const detail =
    !isLater && time !== null ? clockWords(time) : work?.isNew ? "New" : fact;
  return (
    <>
      {isDropBefore && <DropPlace />}
      <li
        data-card=""
        {...(canMove && {
          ...dropEntry(id),
          onPointerDown: drag.onPointerDown,
        })}
        className={cn(
          "data-flying:bg-raised data-flying:shadow-float flex gap-2.25 rounded-[0.8125rem] text-sm leading-[1.35] transition-colors duration-150 data-flying:list-none",
          isDone ? "bg-transparent! px-2 py-1.25" : "bg-panel p-2.5",
          canMove && "hover:bg-track cursor-grab",
          isLater && "p-3",
          drag.lifted?.id === id && "opacity-35",
        )}
      >
        {work && !isDone ? (
          <CardMark entry={entry} />
        ) : (
          <button
            type="button"
            role="checkbox"
            aria-checked={isDone}
            aria-label={title}
            disabled={!!work || isAhead}
            onClick={() => toggle(entry)}
            className={cn(
              "relative mt-px grid size-4.5 shrink-0 place-items-center rounded-full after:absolute after:-inset-2 enabled:cursor-pointer",
              isDone
                ? "bg-[color-mix(in_srgb,var(--muted-foreground)_70%,var(--background))]"
                : "ring-[1.75px] ring-[color-mix(in_srgb,var(--muted-foreground)_45%,var(--background))] ring-inset",
            )}
          >
            {isDone && (
              <Check className="text-background size-3" strokeWidth={3} />
            )}
          </button>
        )}
        <CardText
          entry={entry}
          onOpen={
            work || tracked ? undefined : () => onOpen({ id, what: "details" })
          }
        >
          <b
            className={cn(
              "block break-words",
              isDone
                ? "text-muted-foreground font-[450]"
                : isAhead
                  ? "text-muted-foreground font-medium"
                  : "font-[550]",
            )}
          >
            {title}
          </b>
          {detail && !isDone && (
            <span className="text-muted-foreground mt-0.5 block text-[0.8125rem]">
              {detail}
            </span>
          )}
        </CardText>
      </li>
    </>
  );
}

function CardText({
  entry: { isAhead },
  onOpen,
  children,
}: {
  entry: Entry;
  onOpen?: () => void;
  children: React.ReactNode;
}) {
  const className = "min-w-0 flex-1 rounded-md text-left";
  if (!onOpen || isAhead) return <div className={className}>{children}</div>;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(className, "cursor-pointer")}
    >
      {children}
    </button>
  );
}

const agendaId = (day: DayKey) => `plan-${day}`;

/** Seven days to jump to, on a phone. A dot says that something is planned. */
function Strip({
  week,
  plans,
  now,
}: {
  week: Week;
  plans: DayPlan[];
  now: Date;
}) {
  const today = dayKeyOf(now);
  const arrow =
    "text-muted-foreground grid h-15 w-6 shrink-0 cursor-pointer place-items-center disabled:opacity-30 md:hidden";
  return (
    <nav aria-label={week.words} className="-mx-2 mt-4 flex items-center">
      <button
        type="button"
        aria-label="Earlier week"
        disabled={!week.earlier}
        onClick={week.earlier}
        className={arrow}
      >
        <ChevronLeft className="size-4.5" />
      </button>
      <ol className="flex flex-1 justify-between text-center">
        {plans.map(({ day, entries }) => (
          <li key={day}>
            <button
              type="button"
              aria-label={dateWords(day)}
              onClick={() =>
                document
                  .getElementById(agendaId(day))
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="flex w-9 cursor-pointer flex-col items-center gap-1"
            >
              <span className="text-muted-foreground text-[0.78125rem]">
                {weekdayName(instantOf(day)).charAt(0)}
              </span>
              <span
                className={cn(
                  "text-small grid size-8.5 place-items-center rounded-full font-semibold",
                  day === today && "bg-primary text-primary-foreground",
                )}
              >
                {Number(day.slice(8))}
              </span>
              <span
                className={cn(
                  "size-1 rounded-full",
                  day >= today && entries.length > 0 && "bg-foreground",
                )}
              />
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        aria-label="Later week"
        disabled={!week.later}
        onClick={week.later}
        className={arrow}
      >
        <ChevronRight className="size-4.5" />
      </button>
    </nav>
  );
}

/** The days under each other. Hold a row to lift it to another day. */
function Agenda({
  plans,
  context,
  drag,
  onOpen,
}: ListProps & { plans: DayPlan[] }) {
  const addTodo = useAddTodo();
  const { now } = context;
  const today = dayKeyOf(now);
  // Past days only when somebody looks for them.
  const isThisWeek = plans.some(({ day }) => day === today);
  const shown = plans
    .filter(({ day }) => !isThisWeek || day >= today)
    // What is done today stands on the first tab.
    .map((plan) =>
      plan.day === today
        ? { ...plan, entries: plan.entries.filter(({ doneAt }) => !doneAt) }
        : plan,
    );
  return (
    <>
      {shown.map(({ day, entries, holidays }) => {
        const name = capital(dayName(instantOf(day), now));
        const isNear = name === "Today" || name === "Tomorrow";
        const others = entries.filter(
          (entry) => isMovable(entry) && entry.id !== drag.lifted?.id,
        );
        const spot = isOver(drag, day) ? drag.lifted?.spot : null;
        const isLast = (index: number) =>
          !!spot && spot.index >= others.length && index === others.length - 1;
        return (
          <section
            key={day}
            id={agendaId(day)}
            {...(day >= today && dropList(day))}
            className={cn(
              "rounded-item mt-6 scroll-mt-2",
              spot && others.length === 0 && "bg-panel",
            )}
          >
            <h2 className="mb-0.5 flex items-baseline gap-2">
              <span className="text-section">
                {isNear ? name : weekdayName(instantOf(day))}
              </span>
              <span className="text-muted-foreground text-small">
                {isNear ? dateWords(day) : dayMonthWords(instantOf(day))}
              </span>
            </h2>
            <Rows>
              {holidays.map((holiday) => (
                <HolidayRow key={holiday} name={holiday} />
              ))}
              {entries.map((entry) => {
                const { id, work } = entry;
                const index = others.indexOf(entry);
                return (
                  <EntryRow
                    key={id}
                    entry={entry}
                    context={context}
                    drag={drag}
                    isWeek
                    dropLine={
                      spot && index >= 0 && spot.index === index
                        ? "above"
                        : index >= 0 && isLast(index)
                          ? "below"
                          : null
                    }
                    onOpen={
                      work || entry.tracked || entry.isAhead
                        ? undefined
                        : () => onOpen({ id, what: "details" })
                    }
                    onMove={() => onOpen({ id, what: "move" })}
                  />
                );
              })}
            </Rows>
            {entries.length === 0 && holidays.length === 0 && (
              <button
                type="button"
                disabled={day < today}
                onClick={() => addTodo?.(day)}
                className="text-muted-foreground flex h-11 w-full cursor-pointer items-center gap-2 disabled:cursor-default"
              >
                {day < today ? (
                  "Nothing on this day"
                ) : (
                  <>
                    <Plus className="size-4" aria-hidden />
                    Add
                  </>
                )}
              </button>
            )}
          </section>
        );
      })}
    </>
  );
}
