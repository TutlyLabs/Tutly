"use client";

import { useState } from "react";
import { CalendarX2, ListFilter } from "lucide-react";

import {
  CalendarSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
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

export default function SchedulePage() {
  const q = api.schedule.getScheduleData.useQuery();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeaderSkeleton />
        <CalendarSkeleton className="h-[calc(100dvh-14rem)] min-h-[28rem]" />
      </div>
    );
  }
  if (q.isError || !q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Schedule" />
        <Card>
          <EmptyState
            icon={<CalendarX2 />}
            title="Could not load the schedule"
            description="Something went wrong while fetching your events."
            action={
              <Button variant="outline" size="sm" onClick={() => q.refetch()}>
                Try again
              </Button>
            }
          />
        </Card>
      </div>
    );
  }
  const { events, isAuthorized, holidays } = q.data;

  const legend = (
    <ul className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="bg-primary size-2 rounded-full" />
        Class
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="bg-warning size-2 rounded-full" />
        Assignment due
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="bg-info size-2 rounded-full" />
        Holiday
      </li>
    </ul>
  );

  if (isMobile) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Schedule"
          description="Classes, assignment deadlines and holidays."
          actions={
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="outline">
                  <ListFilter />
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
                <div className="min-h-0 flex-1 overflow-hidden">
                  <EventsSidebar events={events} fullWidth />
                </div>
              </SheetContent>
            </Sheet>
          }
        >
          {legend}
        </PageHeader>
        <Card className="h-[calc(100dvh-17rem)] min-h-[28rem] overflow-hidden">
          <Calendar
            events={events}
            isAuthorized={isAuthorized}
            holidays={holidays}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Schedule"
        description="Classes, assignment deadlines and holidays."
      >
        {legend}
      </PageHeader>
      <div className="flex h-[calc(100dvh-14rem)] min-h-[32rem] gap-4">
        <div className="w-72 shrink-0">
          <EventsSidebar events={events} />
        </div>
        <Card className="min-w-0 flex-1 overflow-hidden">
          <Calendar
            events={events}
            isAuthorized={isAuthorized}
            holidays={holidays}
          />
        </Card>
      </div>
    </div>
  );
}
