"use client";

import dayjs from "dayjs";
import isBetween from "dayjs/plugin/isBetween";
import { CalendarX2, ChevronDown } from "lucide-react";
import { useState } from "react";

import { Badge } from "@tutly/ui/badge";
import { Card } from "@tutly/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@tutly/ui/collapsible";
import { EmptyState } from "@tutly/ui/empty-state";
import { ScrollArea } from "@tutly/ui/scroll-area";
import { cn } from "@tutly/utils";

import { EventDetails } from "./event-details";
import { eventDot, type Event } from "./types";

dayjs.extend(isBetween);

const eventKey = (event: Event) =>
  `${event.type}-${event.link}-${event.startDate.toISOString()}`;

export const EventsSidebar = ({
  events,
  fullWidth = false,
}: {
  events: Event[];
  fullWidth?: boolean;
}) => {
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);

  const getStatusBadge = (startDate: Date, endDate: Date, type: string) => {
    const now = dayjs();
    const start = dayjs(startDate);
    const end = dayjs(endDate);

    if (type === "Holiday" || type === "Assignment") {
      return (
        <Badge
          variant={type === "Holiday" ? "info" : "warning"}
          className="ml-auto"
        >
          {type === "Assignment" ? "Due" : type}
        </Badge>
      );
    }
    if (now.isBetween(start, end, null, "[]")) {
      return (
        <Badge variant="danger" className="ml-auto">
          <span className="bg-destructive inline-block size-1.5 animate-pulse rounded-full" />
          Live
        </Badge>
      );
    }
    if (end.isBefore(now)) {
      return (
        <Badge variant="muted" className="ml-auto">
          Completed
        </Badge>
      );
    } else {
      return (
        <Badge variant="success" className="ml-auto">
          Upcoming
        </Badge>
      );
    }
  };

  const renderEventItem = (event: Event) => (
    <button
      type="button"
      key={eventKey(event)}
      className="hover:bg-muted/60 flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors"
      onClick={() => setSelectedEvent(event)}
    >
      <span
        aria-hidden
        className={cn("size-2 shrink-0 rounded-full", eventDot(event.type))}
      />
      <span className="min-w-0 flex-1">
        <span className="text-foreground block truncate text-sm font-medium">
          {event.name}
        </span>
        <span className="text-muted-foreground block text-xs tabular-nums">
          {dayjs(event.startDate).format("MMM D, YYYY")}
        </span>
      </span>
      {getStatusBadge(event.startDate, event.endDate, event.type)}
    </button>
  );

  const renderAssignmentItem = (assignment: Event) => (
    <button
      type="button"
      key={eventKey(assignment)}
      className="hover:bg-muted/60 flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors"
      onClick={() => setSelectedEvent(assignment)}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          eventDot(assignment.type),
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="text-foreground block truncate text-sm font-medium">
          {assignment.name}
        </span>
        <span className="text-muted-foreground block text-xs tabular-nums">
          Due {dayjs(assignment.endDate).format("MMM D, YYYY")}
        </span>
      </span>
      {getStatusBadge(
        assignment.startDate,
        assignment.endDate,
        assignment.type,
      )}
    </button>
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
    <p className="text-muted-foreground px-2 py-2 text-xs">{message}</p>
  );

  const renderEventSection = (
    title: string,
    eventList: Event[],
    emptyMessage: string,
    defaultOpen = false,
  ) => (
    <Collapsible defaultOpen={defaultOpen} className="space-y-1">
      <CollapsibleTrigger className="group hover:bg-muted/60 flex w-full cursor-pointer items-center justify-between rounded-md p-2 text-left transition-colors">
        <h2 className="text-foreground text-sm font-semibold">
          {title}
          <span className="text-muted-foreground ml-2 text-xs font-medium tabular-nums">
            {eventList.length}
          </span>
        </h2>
        <ChevronDown className="text-muted-foreground size-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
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
      <CollapsibleTrigger className="group hover:bg-muted/60 flex w-full cursor-pointer items-center justify-between rounded-md p-2 text-left transition-colors">
        <h2 className="text-foreground text-sm font-semibold">
          Assignments
          <span className="text-muted-foreground ml-2 text-xs font-medium tabular-nums">
            {assignments.length}
          </span>
        </h2>
        <ChevronDown className="text-muted-foreground size-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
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
    <div className="h-full w-full">
      <Card
        className={
          fullWidth
            ? "h-full rounded-none border-0 p-2 shadow-none"
            : "h-full overflow-hidden p-2"
        }
      >
        <ScrollArea className="h-full">
          <div className="space-y-1 pb-1">
            {renderEventSection("Live now", liveEvents, "No live events", true)}
            {renderEventSection(
              "Upcoming",
              upcomingEvents,
              "No upcoming events",
              true,
            )}
            {renderAssignmentSection(assignments, false)}
            {renderEventSection(
              "Completed",
              completedEvents,
              "No completed events",
              false,
            )}

            {!hasEvents && (
              <EmptyState
                icon={<CalendarX2 />}
                title="Nothing scheduled"
                description="Classes, assignment deadlines and holidays will appear here."
                className="px-2 py-8"
              />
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
