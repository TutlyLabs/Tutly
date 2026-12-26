import { Inbox, Moon } from "lucide-react";

import { AddLine } from "@/components/plan/AddLine";
import type { RowContext } from "@/components/plan/EntryRow";
import { EntryRow } from "@/components/plan/EntryRow";
import { titleOf } from "@/components/plan/facts";
import { OfflineNote } from "@/components/plan/Notes";
import { WeekPanel } from "@/components/week/WeekPanel";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import { dateWords } from "@/components/plan/words";
import type { Entry } from "@/lib/planner/entries";
import { clockOf, isMovable, listOf, todayOf } from "@/lib/planner/entries";
import type { CourseWork } from "@/lib/planner/types";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import { FirstSteps } from "./FirstSteps";
import { HolidayRow } from "./HolidayRow";
import { SortableRows } from "./SortableRows";

const EVENING = "20:00";
const SHOWN_TOMORROW = 5;

/** On a phone the buttons of a long row stand below its words. */
const WRAPPING = "max-md:flex-wrap max-md:*:data-[slot=button]:h-9";

const things = (count: number) =>
  count === 1 ? "One thing" : `${count} things`;

export function TodayView({
  entries: all,
  work,
  context,
  leaving,
  hasPicture,
  isWaiting,
  isOffline,
}: {
  entries: readonly Entry[];
  work: CourseWork | undefined;
  context: RowContext;
  leaving: ReadonlySet<string>;
  hasPicture: boolean;
  /** The work of the courses is still on its way. */
  isWaiting: boolean;
  isOffline: boolean;
}) {
  const { now } = context;
  const today = dayKeyOf(now);
  const { move } = usePlanActions();
  // A row that was just ticked still stands where it was.
  const entries = all.map((entry) =>
    leaving.has(entry.id) ? { ...entry, doneAt: null } : entry,
  );
  const { open, old, done } = todayOf(entries, now);
  const hasTodos = entries.some(
    ({ todo, work: item, tracked }) => tracked ?? (todo && !item),
  );
  const isFirstDay = work?.isNew === true && !hasTodos;
  const left = open.filter(isMovable).filter(({ id }) => !leaving.has(id));
  const isEvening = clockOf(now) >= EVENING;
  const isAllDone = !isWaiting && open.length === 0 && old.length === 0;

  return (
    <>
      <div className="max-md:hidden">
        <AddLine day={today} />
      </div>
      {isOffline && <OfflineNote />}
      <WeekPanel now={now} />
      <Section
        title={isFirstDay ? "First steps" : dateWords(today)}
        className="mt-6.5 max-md:mt-4.5"
      >
        {isAllDone && !isFirstDay ? (
          done.length > 0 ? (
            <DoneForToday count={done.length} />
          ) : (
            <EmptyState thing="calendar" title="Nothing for today">
              Write down what you want to do, or enjoy the day.
            </EmptyState>
          )
        ) : (
          <SortableRows
            entries={open}
            day={today}
            context={context}
            leaving={leaving}
          >
            {isFirstDay && (
              <FirstSteps
                mentor={work.mentor}
                hasPicture={hasPicture}
                hasTodos={hasTodos}
              />
            )}
            {old.length > 0 && (
              <Row
                className={WRAPPING}
                lead={
                  <RowMark>
                    <Inbox aria-hidden />
                  </RowMark>
                }
                title={
                  old.length === 1
                    ? "One todo from before"
                    : `${old.length} todos from before`
                }
                facts={old.map(titleOf).join(", ")}
              >
                <span className="flex gap-2 max-md:w-full max-md:pl-13">
                  <Button variant="secondary" onClick={() => move(old, null)}>
                    Put in Later
                  </Button>
                  <Button variant="secondary" onClick={() => move(old, today)}>
                    Move to today
                  </Button>
                </span>
              </Row>
            )}
            {isEvening && left.length > 0 && (
              <Row
                className={WRAPPING}
                lead={
                  <RowMark>
                    <Moon aria-hidden />
                  </RowMark>
                }
                title={
                  left.length === 1
                    ? "One is left for today"
                    : `${left.length} are left for today`
                }
                facts="What stays here moves to tomorrow by itself."
              >
                <span className="max-md:w-full max-md:pl-13">
                  <Button
                    variant="secondary"
                    onClick={() => move(left, addDays(today, 1))}
                  >
                    Move to tomorrow
                  </Button>
                </span>
              </Row>
            )}
          </SortableRows>
        )}
      </Section>
      {isAllDone && !isFirstDay && (
        <Tomorrow entries={entries} work={work} context={context} />
      )}
      {done.length > 0 && (
        <Section
          title="Done"
          aside={
            <span className="text-muted-foreground text-small">
              {done.length} today
            </span>
          }
        >
          <Rows>
            {done.map((entry) => (
              <EntryRow key={entry.id} entry={entry} context={context} />
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}

function DoneForToday({ count }: { count: number }) {
  const { data: week } = api.home.week.useQuery();
  const today = dayKeyOf(new Date());
  const counts = week?.some(({ day, isActive }) => day === today && isActive);
  return (
    <div
      data-slot="panel"
      className="bg-panel rounded-panel flex min-h-75 flex-col items-center justify-center px-5 py-7 text-center"
    >
      <img
        src="/figures/things/party.webp"
        alt=""
        width={112}
        height={112}
        className="size-28"
      />
      <p className="text-title mt-4">Done for today</p>
      <p className="text-muted-foreground mt-1.5">
        {counts
          ? `${things(count)}, and the day has its tick.`
          : `${things(count)}. The rest of the day is yours.`}
      </p>
    </div>
  );
}

function Tomorrow({
  entries,
  work,
  context,
}: {
  entries: readonly Entry[];
  work: CourseWork | undefined;
  context: RowContext;
}) {
  const day = addDays(dayKeyOf(context.now), 1);
  const list = listOf(entries, day, context.now).slice(0, SHOWN_TOMORROW);
  const holidays = work?.holidays.filter(
    ({ from, to }) => from <= day && day <= to,
  );
  if (list.length === 0 && !holidays?.length) return null;
  return (
    <Section
      title="Tomorrow"
      aside={
        <span className="text-muted-foreground text-small">
          {dateWords(day)}
        </span>
      }
    >
      <Rows>
        {holidays?.map(({ name }) => <HolidayRow key={name} name={name} />)}
        {list.map((entry) => (
          <EntryRow key={entry.id} entry={entry} context={context} />
        ))}
      </Rows>
    </Section>
  );
}
