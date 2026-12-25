"use client";

import { useMemo, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import {
  addYears,
  endOfWeek,
  endOfYear,
  startOfDay,
  startOfWeek,
  startOfYear,
  subDays,
} from "date-fns";
import { ListFilter } from "lucide-react";

import { CalendarSkeleton } from "@/components/loader/Skeletons";
import { Button } from "@tutly/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@tutly/ui/sheet";
import { useIsMobile } from "@tutly/hooks";
import { api } from "@/trpc/react";

import { Calendar } from "./_components/calendar";
import { EventsSidebar } from "./_components/events";
import { toLocalEvent } from "./_components/types";

/** How far back the event list reaches, and how much each click adds. */
const LIST_DAYS = 30;

export default function SchedulePage() {
  const [today] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const [listDays, setListDays] = useState(LIST_DAYS);

  // A whole year at a time, plus the days its first and last weeks borrow.
  const calendar = api.schedule.getScheduleData.useQuery(
    {
      from: startOfWeek(startOfYear(selectedDate)),
      to: endOfWeek(endOfYear(selectedDate)),
    },
    { placeholderData: keepPreviousData },
  );
  const list = api.schedule.getScheduleData.useQuery(
    { from: startOfDay(subDays(today, listDays)), to: addYears(today, 1) },
    { placeholderData: keepPreviousData },
  );
  const events = useMemo(
    () => calendar.data?.events.map(toLocalEvent) ?? [],
    [calendar.data],
  );
  const listed = useMemo(
    () => list.data?.events.map(toLocalEvent) ?? [],
    [list.data],
  );
  const showEarlier = () => setListDays((days) => days + LIST_DAYS);
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  if (calendar.isLoading || list.isLoading) return <CalendarSkeleton />;
  if (!calendar.data || !list.data) {
    return (
      <div className="text-muted-foreground bg-card flex h-64 items-center justify-center rounded-xl border text-sm">
        Failed to load schedule data.
      </div>
    );
  }
  const { isAuthorized, holidays } = calendar.data;

  if (isMobile) {
    return (
      <div className="mx-auto flex h-[calc(100vh-7rem)] w-full max-w-7xl flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-foreground text-lg font-semibold">Schedule</h1>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <ListFilter className="h-4 w-4" />
                Events
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
            >
              <SheetHeader className="border-b px-4 py-3">
                <SheetTitle className="text-base">Events</SheetTitle>
              </SheetHeader>
              <div className="flex-1 overflow-hidden">
                <EventsSidebar
                  events={listed}
                  onShowEarlier={showEarlier}
                  fullWidth
                />
              </div>
            </SheetContent>
          </Sheet>
        </div>
        <div className="bg-card min-h-0 flex-1 overflow-hidden rounded-xl border shadow-sm">
          <Calendar
            events={events}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            isAuthorized={isAuthorized}
            holidays={holidays}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-7rem)] w-full max-w-7xl gap-4">
      <div className="w-[280px] shrink-0">
        <EventsSidebar events={listed} onShowEarlier={showEarlier} />
      </div>
      <div className="bg-card min-w-0 flex-1 overflow-hidden rounded-xl border shadow-sm">
        <Calendar
          events={events}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          isAuthorized={isAuthorized}
          holidays={holidays}
        />
      </div>
    </div>
  );
}
