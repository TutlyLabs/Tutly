"use client";

import { useMemo, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

import type { LatelyItem } from "@/components/learn/Lately";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { LatelyDays } from "@/components/learn/Lately";
import { api } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Section } from "@tutly/ui/section";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import type { DayKey } from "@tutly/utils/engagement";
import {
  addDays,
  dayKeyOf,
  daysOfWeek,
  startOfDay,
} from "@tutly/utils/engagement";

import type { Holiday, ScheduleData } from "./items";
import type { DaysOf } from "./MonthCard";
import { ComingUp, OneDay } from "./Agenda";
import { DayStrip, stripWeeks } from "./DayStrip";
import { HolidayDialog } from "./HolidayDialog";
import { HolidaysPanel } from "./HolidaysPanel";
import { daysOfMonth, monthOf, monthTitle, onDays, rangeOf } from "./items";
import { MonthButtons, MonthCard } from "./MonthCard";
import { MonthGrid } from "./MonthGrid";
import { AgendaSkeleton, ScheduleSkeleton } from "./ScheduleSkeleton";
import { usePlace } from "./use-place";

const YEAR = 365;
const LATELY_SHOWN = 12;
const NOTHING: DaysOf = new Map();

export function Schedule() {
  const [now] = useState(() => new Date());
  const coming = api.schedule.between.useQuery({
    from: now,
    to: startOfDay(addDays(dayKeyOf(now), YEAR)),
  });

  if (coming.data) return <Loaded data={coming.data} now={now} />;
  if (!coming.isError) return <ScheduleSkeleton />;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <Heading />
      <Section title="Coming up" className="mt-0">
        <LoadError onRetry={() => void coming.refetch()} />
      </Section>
    </div>
  );
}

/** The top bar says it on a desktop. */
const Heading = () => <h1 className="text-title mb-3 md:sr-only">Schedule</h1>;

function useLately(courses: ScheduleData["courses"], isStudent: boolean) {
  return api.useQueries(
    (t) =>
      (isStudent ? courses : []).map(({ id }) =>
        t.home.lately({ courseId: id, all: true }),
      ),
    {
      combine: (results) => {
        const items: LatelyItem[] = [];
        const known = new Set<string>();
        results.forEach(({ data }, index) => {
          for (const item of data ?? []) {
            // A direct message is in the list of each course.
            const key = `${item.kind} ${item.at.toISOString()}`;
            const courseId = courses[index]?.id;
            if (known.has(key) || !courseId) continue;
            known.add(key);
            items.push({ ...item, courseId });
          }
        });
        return {
          isLoading: results.some((result) => result.isLoading),
          items: items
            .sort((a, b) => b.at.getTime() - a.at.getTime())
            .slice(0, LATELY_SHOWN),
        };
      },
    },
  );
}

function Loaded({ data, now }: { data: ScheduleData; now: Date }) {
  const { user } = useAuthSession();
  const isStudent = user?.role === "STUDENT";
  const isPhone = useIsMobile();
  const [place, go] = usePlace();
  const [editing, setEditing] = useState<Holiday | "new" | null>(null);
  const lately = useLately(data.courses, isStudent);
  const { items, courses, canAddHoliday } = data;
  const today = dayKeyOf(now);

  const days = useMemo(
    () =>
      isPhone
        ? stripWeeks(today).flatMap(daysOfWeek)
        : daysOfMonth(place.month),
    [isPhone, today, place.month],
  );
  const isInside = (day: DayKey) => days.includes(day);
  const around = api.schedule.between.useQuery(rangeOf(days), {
    placeholderData: keepPreviousData,
  });
  const byDay = useMemo(
    () => (around.data ? onDays(around.data.items, days) : NOTHING),
    [around.data, days],
  );

  const isNew = isStudent && items.length === 0 && lately.items.length === 0;
  if (isNew && !place.day) {
    if (lately.isLoading) return <ScheduleSkeleton />;
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <Heading />
        <EmptyPage thing="calendar" title="Nothing planned yet">
          Classes, due dates and holidays show here as soon as your college adds
          them.
        </EmptyPage>
      </div>
    );
  }

  const rows = { showCourse: courses.length > 1, onEdit: setEditing };
  const holidays = items.filter((item) => item.kind === "holiday");
  const openDay = (day: DayKey) =>
    go({
      view: "agenda",
      day: day === place.day ? null : day,
      month: monthOf(isPhone || !isInside(day) ? day : place.month),
    });
  const isMonth = place.view === "month" && !isPhone;

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <Heading />
      <div className="flex min-h-10 items-center justify-between gap-4 max-md:hidden">
        <Tabs
          value={isMonth ? "month" : "agenda"}
          onValueChange={(view) =>
            go({ view: view === "month" ? "month" : "agenda", day: null })
          }
        >
          <TabsList>
            <TabsTrigger value="agenda">Agenda</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
          </TabsList>
        </Tabs>
        {isMonth && (
          <MonthButtons month={place.month} onMonth={(month) => go({ month })}>
            <h2
              aria-live="polite"
              className="min-w-36 text-center font-semibold"
            >
              {monthTitle(place.month)}
            </h2>
          </MonthButtons>
        )}
      </div>

      {isMonth ? (
        around.isError ? (
          <LoadError className="mt-5" onRetry={() => void around.refetch()} />
        ) : (
          <MonthGrid
            month={place.month}
            {...{ today, byDay }}
            onDay={openDay}
          />
        )
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
          <div className="min-w-0">
            {isPhone && (
              <DayStrip
                {...{ today, byDay }}
                selected={place.day}
                onDay={openDay}
              />
            )}
            {!place.day ? (
              <>
                <ComingUp {...rows} items={items} from={now} />
                {lately.items.length > 0 && <LatelyDays items={lately.items} />}
              </>
            ) : around.isError ? (
              <LoadError
                className="mt-7"
                onRetry={() => void around.refetch()}
              />
            ) : around.data && !around.isPlaceholderData ? (
              <OneDay
                {...rows}
                key={place.day}
                day={place.day}
                items={byDay.get(place.day) ?? []}
                onBack={() => go({ day: null })}
              />
            ) : (
              <div className="mt-7">
                <AgendaSkeleton days={2} />
              </div>
            )}
          </div>
          <aside className="space-y-4 max-lg:mt-9 lg:mt-7">
            {!isPhone && (
              <MonthCard
                month={place.month}
                {...{ today, byDay }}
                selected={place.day}
                onMonth={(month) => go({ month })}
                onDay={openDay}
              />
            )}
            <HolidaysPanel
              holidays={holidays}
              canAdd={canAddHoliday}
              onAdd={() => setEditing("new")}
              onEdit={setEditing}
            />
          </aside>
        </div>
      )}
      <HolidayDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
