"use client";

import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  format,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from "date-fns";
import { CalendarOff, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Button, buttonVariants } from "@tutly/ui/button";
import { Calendar as CalendarPicker } from "@tutly/ui/calendar";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { ScrollArea } from "@tutly/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { Textarea } from "@tutly/ui/textarea";
import { api } from "@/trpc/react";
import AddHolidayDialog from "@/app/(protected)/dashboard/_components/Holidays";

import { DayView } from "./day-view";
import { EventDetails } from "./event-details";
import { MonthView } from "./month-view";
import type { Event, Holiday } from "./types";
import { WeekView } from "./week-view";
import { YearView } from "./year-view";

type ViewType = "day" | "week" | "month" | "year";

// The edit dialog is a free-form draft: dates round-trip through ISO strings.
type HolidayDraft = {
  id: string;
  reason: string;
  description: string | null;
  startDate: string;
  endDate: string;
};

interface CalendarProps {
  events: Event[];
  holidays?: Holiday[];
  isAuthorized?: boolean;
}

export const Calendar = ({
  events,
  holidays,
  isAuthorized = false,
}: CalendarProps) => {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [view, setView] = useState<ViewType>("month");
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [selectedView, setSelectedView] = useState<"calendar" | "holidays">(
    "calendar",
  );
  const [editingHoliday, setEditingHoliday] = useState<HolidayDraft | null>(
    null,
  );

  const { mutate: deleteHoliday } = api.holidays.deleteHoliday.useMutation({
    onSuccess: () => {
      toast.success("Holiday deleted successfully");
      router.refresh();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete holiday");
    },
  });

  const { mutate: editHolidays } = api.holidays.editHolidays.useMutation({
    onSuccess: () => {
      toast.success("Holiday updated successfully");
      router.refresh();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update holiday");
    },
  });

  const navigateToday = () => setSelectedDate(new Date());

  const navigate = (direction: "prev" | "next") => {
    if (view === "day") {
      setSelectedDate(
        direction === "prev"
          ? subDays(selectedDate, 1)
          : addDays(selectedDate, 1),
      );
    } else if (view === "week") {
      setSelectedDate(
        direction === "prev"
          ? subWeeks(selectedDate, 1)
          : addWeeks(selectedDate, 1),
      );
    } else if (view === "month") {
      setSelectedDate(
        direction === "prev"
          ? subMonths(selectedDate, 1)
          : addMonths(selectedDate, 1),
      );
    } else if (view === "year") {
      setSelectedDate(
        direction === "prev"
          ? subYears(selectedDate, 1)
          : addYears(selectedDate, 1),
      );
    }
  };

  const handleEventClick = (event: Event) => {
    setSelectedEvent(event);
  };

  const handleDelete = (id: string) => {
    deleteHoliday({ id });
  };

  const handleEditSubmit = (holidayData: HolidayDraft | null) => {
    if (!holidayData) return;
    const { id, reason, description, startDate, endDate } = holidayData;
    editHolidays({
      id,
      reason,
      description: description ?? undefined,
      startDate,
      endDate,
    });
  };

  const openEditDialog = (holiday: Holiday) => {
    setEditingHoliday({
      id: holiday.id,
      reason: holiday.reason,
      description: holiday.description,
      startDate: holiday.startDate.toISOString(),
      endDate: holiday.endDate.toISOString(),
    });
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-col items-stretch gap-3 border-b p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {isAuthorized && (
            <Tabs
              value={selectedView}
              onValueChange={(value) =>
                setSelectedView(value as "calendar" | "holidays")
              }
            >
              <TabsList>
                <TabsTrigger value="calendar">Calendar</TabsTrigger>
                <TabsTrigger value="holidays">Holidays</TabsTrigger>
              </TabsList>
            </Tabs>
          )}

          {selectedView === "calendar" && (
            <Tabs
              value={view}
              onValueChange={(value) => setView(value as ViewType)}
            >
              <TabsList>
                <TabsTrigger value="day">Day</TabsTrigger>
                <TabsTrigger value="week">Week</TabsTrigger>
                <TabsTrigger value="month">Month</TabsTrigger>
                <TabsTrigger value="year">Year</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
        </div>
        {selectedView === "calendar" ? (
          <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-3">
            <span className="text-foreground text-sm font-semibold tabular-nums">
              {format(selectedDate, "d MMM yyyy")}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                onClick={() => navigate("prev")}
                aria-label="Previous"
              >
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="sm" onClick={navigateToday}>
                Today
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                onClick={() => navigate("next")}
                aria-label="Next"
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-end">
            <AddHolidayDialog />
          </div>
        )}
      </header>

      {selectedView === "calendar" ? (
        <>
          <main className="min-h-0 flex-1 overflow-auto">
            {view === "day" && (
              <DayView
                selectedDate={selectedDate}
                events={events}
                onEventClick={handleEventClick}
              />
            )}
            {view === "week" && (
              <WeekView
                selectedDate={selectedDate}
                events={events}
                onEventClick={handleEventClick}
              />
            )}
            {view === "month" && (
              <MonthView
                selectedDate={selectedDate}
                events={events}
                onEventClick={handleEventClick}
              />
            )}
            {view === "year" && (
              <YearView
                selectedDate={selectedDate}
                events={events}
                onEventClick={handleEventClick}
              />
            )}
          </main>

          {selectedEvent && (
            <EventDetails
              event={selectedEvent}
              onClose={() => setSelectedEvent(null)}
            />
          )}
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
          <h2 className="text-foreground mb-4 text-base font-semibold">
            Holidays
          </h2>
          {holidays && holidays.length > 0 ? (
            <ScrollArea className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reason</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>From</TableHead>
                    <TableHead>To</TableHead>
                    {isAuthorized && (
                      <TableHead className="text-right">Actions</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holidays.map((holiday) => (
                    <TableRow key={holiday.id}>
                      <TableCell className="font-medium">
                        {holiday.reason}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {holiday.description || "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {format(
                          new Date(holiday.startDate),
                          "EEE, MMM d, yyyy",
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {format(new Date(holiday.endDate), "EEE, MMM d, yyyy")}
                      </TableCell>
                      {isAuthorized && (
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openEditDialog(holiday)}
                                >
                                  Edit
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
                                <DialogHeader>
                                  <DialogTitle>Edit holiday</DialogTitle>
                                  <DialogDescription>
                                    Update the reason, description or dates.
                                  </DialogDescription>
                                </DialogHeader>
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    handleEditSubmit(editingHoliday);
                                  }}
                                  className="space-y-4"
                                >
                                  <div className="space-y-4">
                                    <div className="space-y-2">
                                      <Label htmlFor="reason">Reason</Label>
                                      <Input
                                        id="reason"
                                        value={editingHoliday?.reason || ""}
                                        onChange={(e) =>
                                          setEditingHoliday((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  reason: e.target.value,
                                                }
                                              : prev,
                                          )
                                        }
                                        required
                                      />
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="description">
                                        Description
                                      </Label>
                                      <Textarea
                                        id="description"
                                        value={
                                          editingHoliday?.description || ""
                                        }
                                        onChange={(e) =>
                                          setEditingHoliday((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  description: e.target.value,
                                                }
                                              : prev,
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="startDate">
                                        Start date
                                      </Label>
                                      <CalendarPicker
                                        id="startDate"
                                        mode="single"
                                        selected={
                                          editingHoliday
                                            ? new Date(editingHoliday.startDate)
                                            : undefined
                                        }
                                        onSelect={(date) =>
                                          setEditingHoliday((prev) =>
                                            prev && date
                                              ? {
                                                  ...prev,
                                                  startDate: date.toISOString(),
                                                }
                                              : prev,
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="endDate">End date</Label>
                                      <CalendarPicker
                                        id="endDate"
                                        mode="single"
                                        selected={
                                          editingHoliday
                                            ? new Date(editingHoliday.endDate)
                                            : undefined
                                        }
                                        onSelect={(date) =>
                                          setEditingHoliday((prev) =>
                                            prev && date
                                              ? {
                                                  ...prev,
                                                  endDate: date.toISOString(),
                                                }
                                              : prev,
                                          )
                                        }
                                      />
                                    </div>
                                  </div>
                                  <DialogFooter>
                                    <DialogClose asChild>
                                      <Button type="button" variant="outline">
                                        Cancel
                                      </Button>
                                    </DialogClose>
                                    <Button type="submit">Save changes</Button>
                                  </DialogFooter>
                                </form>
                              </DialogContent>
                            </Dialog>

                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:bg-destructive/12 hover:text-destructive"
                                >
                                  Delete
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className="sm:max-w-md">
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Delete this holiday?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This action cannot be undone. This will
                                    permanently delete the holiday.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => handleDelete(holiday.id)}
                                    className={buttonVariants({
                                      variant: "destructive",
                                    })}
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          ) : (
            <EmptyState
              icon={<CalendarOff />}
              title="No holidays scheduled"
              description="Add a holiday to block out days on the calendar."
            />
          )}
        </div>
      )}
    </div>
  );
};
