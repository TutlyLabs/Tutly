"use client";

import dayjs from "dayjs";
import isBetween from "dayjs/plugin/isBetween";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { CiStreamOn } from "react-icons/ci";
import { MdEventRepeat } from "react-icons/md";
import { PiTagChevronBold } from "react-icons/pi";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@tutly/ui/collapsible";
import { ScrollArea } from "@tutly/ui/scroll-area";

import { EventDetails } from "./event-details";
import type { Event } from "./types";

dayjs.extend(isBetween);

const eventKey = (event: Event) =>
  `${event.type}-${event.link}-${event.startDate.toISOString()}`;

export const EventsSidebar = ({
  events,
  onShowEarlier,
  fullWidth = false,
}: {
  events: Event[];
  onShowEarlier: () => void;
  fullWidth?: boolean;
}) => {
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);

  const getStatusBadge = (startDate: Date, endDate: Date, type: string) => {
    const now = dayjs();
    const start = dayjs(startDate);
    const end = dayjs(endDate);

    if (type === "Holiday" || type === "Assignment") {
      return (
        <span className="bg-primary/10 text-primary border-primary/30 ml-auto inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium">
          {type}
        </span>
      );
    }
    if (now.isBetween(start, end, null, "[]")) {
      return (
        <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-purple-500/30 bg-purple-500/15 px-2.5 py-1 text-[11px] font-medium text-purple-600 dark:text-purple-400">
          <CiStreamOn className="h-3 w-3" /> Live
        </span>
      );
    }
    if (end.isBefore(now)) {
      return (
        <span className="ml-auto inline-flex items-center rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-400">
          Completed
        </span>
      );
    } else {
      return (
        <span className="ml-auto inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          Upcoming
        </span>
      );
    }
  };

  const renderEventItem = (event: Event) => (
    <div
      key={eventKey(event)}
      className="bg-muted/40 hover:bg-muted/70 mb-2 flex cursor-pointer items-center gap-3 rounded-md p-3 transition-colors"
      onClick={() => setSelectedEvent(event)}
    >
      <PiTagChevronBold className="h-5 w-5 text-gray-600 dark:text-gray-300" />
      <div>
        <h1 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
          {event.name}
        </h1>
      </div>
      {getStatusBadge(event.startDate, event.endDate, event.type)}
    </div>
  );

  const renderAssignmentItem = (assignment: Event) => (
    <div
      key={eventKey(assignment)}
      className="bg-muted/40 hover:bg-muted/70 mb-2 flex cursor-pointer items-center gap-3 rounded-md p-3 transition-colors"
      onClick={() => setSelectedEvent(assignment)}
    >
      <div>
        <h1 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
          {assignment.name}
        </h1>
      </div>
      {getStatusBadge(
        assignment.startDate,
        assignment.endDate,
        assignment.type,
      )}
    </div>
  );

  const now = dayjs();
  const assignments = events?.filter((event) => event.type === "Assignment");
  const otherEvents = events?.filter((event) => event.type !== "Assignment");

  // live events
  const liveEvents = otherEvents?.filter((event) =>
    now.isBetween(dayjs(event.startDate), dayjs(event.endDate), null, "[]"),
  );

  // upcoming events
  const upcomingEvents = otherEvents?.filter((event) =>
    dayjs(event.startDate).isAfter(now),
  );

  // completed events
  const completedEvents = otherEvents?.filter((event) =>
    dayjs(event.endDate).isBefore(now),
  );

  const renderEmptyState = (message: string) => (
    <div className="flex flex-col items-center justify-center gap-2 py-4">
      <MdEventRepeat className="text-muted-foreground/50 h-12 w-12 md:h-16 md:w-16" />
      <span className="text-muted-foreground text-center text-xs">
        {message}
      </span>
    </div>
  );

  const renderEventSection = (
    title: string,
    eventList: Event[],
    emptyMessage: string,
    defaultOpen = false,
  ) => (
    <Collapsible defaultOpen={defaultOpen} className="space-y-1">
      <CollapsibleTrigger className="hover:bg-accent flex w-full items-center justify-between rounded-md p-2 text-left">
        <h2 className="text-foreground text-base font-bold">{title}</h2>
        <ChevronDown className="text-muted-foreground h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-1">
        {eventList.length === 0
          ? renderEmptyState(emptyMessage)
          : eventList.map(renderEventItem)}
      </CollapsibleContent>
    </Collapsible>
  );

  const renderAssignmentSection = (
    assignments: Event[],
    defaultOpen = false,
  ) => (
    <Collapsible defaultOpen={defaultOpen} className="space-y-1">
      <CollapsibleTrigger className="hover:bg-accent flex w-full items-center justify-between rounded-md p-2 text-left">
        <h2 className="text-foreground text-base font-bold">Assignments</h2>
        <ChevronDown className="text-muted-foreground h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-1">
        {assignments.length === 0
          ? renderEmptyState("No assignments available")
          : assignments.map(renderAssignmentItem)}
      </CollapsibleContent>
    </Collapsible>
  );

  // Determine if we have content for the sidebar
  const hasEvents =
    liveEvents.length > 0 ||
    upcomingEvents.length > 0 ||
    completedEvents.length > 0 ||
    assignments.length > 0;

  return (
    <div className={fullWidth ? "h-full w-full" : "w-full"}>
      <Card
        className={
          fullWidth
            ? "bg-card h-full rounded-none border-0 p-3 shadow-none"
            : "bg-card h-full rounded-xl p-3 shadow-sm"
        }
      >
        <ScrollArea className={fullWidth ? "h-full" : "h-[calc(100vh-8rem)]"}>
          <div className="space-y-2 pb-1">
            {renderEventSection(
              "Live Events",
              liveEvents,
              "No live events",
              true,
            )}
            {renderEventSection(
              "Upcoming Events",
              upcomingEvents,
              "No upcoming events",
              true,
            )}
            {renderAssignmentSection(assignments, false)}
            {renderEventSection(
              "Completed Events",
              completedEvents,
              "No completed events",
              false,
            )}

            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={onShowEarlier}
            >
              Show earlier events
            </Button>

            {!hasEvents && (
              <div className="text-muted-foreground flex flex-col items-center justify-center py-4">
                <MdEventRepeat className="text-muted-foreground/50 h-8 w-8" />
                <p className="mt-2 text-center text-sm">No events scheduled</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </Card>

      {selectedEvent && (
        <EventDetails
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </div>
  );
};
