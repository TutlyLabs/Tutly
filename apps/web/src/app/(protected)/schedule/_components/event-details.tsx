"use client";

import Link from "next/link";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Badge } from "@tutly/ui/badge";

import type { Event } from "./types";

interface EventDetailsProps {
  event: Event;
  onClose: () => void;
}

export function EventDetails({ event, onClose }: EventDetailsProps) {
  return (
    <AlertDialog open={true} onOpenChange={onClose}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <Badge
            className="mx-auto sm:mx-0"
            variant={
              event.type === "Holiday"
                ? "info"
                : event.type === "Assignment"
                  ? "warning"
                  : "secondary"
            }
          >
            {event.type}
          </Badge>
          <AlertDialogTitle>{event.name}</AlertDialogTitle>
          <AlertDialogDescription>{event.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onClose}>Close</AlertDialogCancel>
          {event.type !== "Holiday" && (
            <AlertDialogAction asChild>
              <Link href={event.link}>View</Link>
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
