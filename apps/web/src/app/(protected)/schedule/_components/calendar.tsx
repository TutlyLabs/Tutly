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
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { MdHolidayVillage } from "react-icons/md";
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
import { Button } from "@tutly/ui/button";
import { Calendar as CalendarPicker } from "@tutly/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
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
import { useRefresh } from "@/hooks/use-refresh";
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
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  holidays?: Holiday[];
  isAuthorized?: boolean;
}

export const Calendar = ({
  events,
  selectedDate,
  onSelectDate: setSelectedDate,
  holidays,
  isAuthorized = false,
}: CalendarProps) => {
  const refresh = useRefresh();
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
      refresh();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to delete holiday");
    },
  });

  const { mutate: editHolidays } = api.holidays.editHolidays.useMutation({
    onSuccess: () => {
      toast.success("Holiday updated successfully");
      refresh();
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
            <span className="text-foreground text-sm font-semibold sm:text-base">
              {format(selectedDate, "d MMM yyyy")}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => navigate("prev")}
                aria-label="Previous"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={navigateToday}
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => navigate("next")}
                aria-label="Next"
              >
                <ChevronRight className="h-4 w-4" />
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
        <div className="bg-background mt-4 overflow-x-auto rounded-lg p-6 shadow-md">
          <div className="flex justify-between">
            <h2 className="mb-6 text-xl font-bold">List of Holidays</h2>
          </div>
          {holidays && holidays.length > 0 ? (
            <ScrollArea className="max-h-[80vh] rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-semibold">Reason</TableHead>
                    <TableHead className="font-semibold">Description</TableHead>
                    <TableHead className="font-semibold">From</TableHead>
                    <TableHead className="font-semibold">To</TableHead>
                    {isAuthorized && (
                      <TableHead className="font-semibold">Actions</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holidays.map((holiday) => (
                    <TableRow key={holiday.id}>
                      <TableCell>{holiday.reason}</TableCell>
                      <TableCell>
                        {holiday.description || "No description available"}
                      </TableCell>
                      <TableCell>
                        {format(
                          new Date(holiday.startDate),
                          "MMMM d, yyyy, EEEE",
                        )}
                      </TableCell>
                      <TableCell>
                        {format(
                          new Date(holiday.endDate),
                          "MMMM d, yyyy, EEEE",
                        )}
                      </TableCell>
                      {isAuthorized && (
                        <TableCell>
                          <div className="flex gap-2">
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
                              <DialogContent>
                                <DialogHeader>
                                  <DialogTitle>Edit Holiday</DialogTitle>
                                  <DialogDescription>
                                    Make changes to the holiday details here.
                                    Click save when you&apos;re done.
                                  </DialogDescription>
                                </DialogHeader>
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    handleEditSubmit(editingHoliday);
                                  }}
                                >
                                  <ScrollArea className="h-full overflow-auto">
                                    <div className="p-3">
                                      <label htmlFor="reason">Reason</label>
                                      <Input
                                        id="reason"
                                        className="mt-2"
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
                                    <div className="p-3">
                                      <label htmlFor="description">
                                        Description
                                      </label>
                                      <Textarea
                                        id="description"
                                        className="mt-2"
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
                                    <div className="p-3">
                                      <label htmlFor="startDate">
                                        Start Date
                                      </label>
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
                                        className="mt-2"
                                      />
                                    </div>
                                    <div className="p-3">
                                      <label htmlFor="endDate">End Date</label>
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
                                        className="mt-2"
                                      />
                                    </div>
                                  </ScrollArea>
                                  <DialogFooter>
                                    <Button type="submit" className="mt-4">
                                      Save changes
                                    </Button>
                                  </DialogFooter>
                                </form>
                              </DialogContent>
                            </Dialog>

                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="destructive" size="sm">
                                  Delete
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Are you absolutely sure?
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
            <div className="flex flex-col items-center justify-center rounded-lg p-8">
              <MdHolidayVillage className="text-muted-foreground mb-4 h-16 w-16 md:h-24 md:w-24" />
              <h1 className="text-base font-semibold">No holidays scheduled</h1>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
