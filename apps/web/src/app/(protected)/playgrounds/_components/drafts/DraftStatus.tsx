"use client";

import { useSandpack } from "@codesandbox/sandpack-react";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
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
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { cn } from "@tutly/utils";

import type { DraftState } from "@/lib/drafts/keeper";

import { downloadProjectZip } from "../ide/fileOps";
import { useDraft } from "./DraftProvider";

const UNDO_MS = 60_000;

interface Look {
  label: string;
  detail: string;
  /** The student has to do something, or should at least know. */
  isUrgent?: boolean;
}

function timeOf(at: Date): string {
  const isToday = at.toDateString() === new Date().toDateString();
  const time = at.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (isToday) return `at ${time}`;
  const day = at.toLocaleDateString([], { day: "numeric", month: "short" });
  return `on ${day} at ${time}`;
}

export function lookOf(state: DraftState): Look {
  switch (state.kind) {
    case "idle":
      return {
        label: "Saves as you type",
        detail: "Close the tab whenever you like and go on from any device.",
      };
    case "saving":
      return {
        label: "Saving…",
        detail: "Your latest changes are on their way.",
      };
    case "saved":
      return {
        label: "Saved",
        detail: `Saved ${timeOf(state.at)}. You can go on from any device.`,
      };
    case "local":
      return state.problem
        ? {
            label: "Only on this device",
            detail: `${state.problem} Your code is kept in this browser only. Download a copy to be safe.`,
            isUrgent: true,
          }
        : {
            label: "Saved on this device",
            detail:
              "Tutly cannot be reached right now. Keep working; your code is sent as soon as it can be.",
          };
    case "conflict":
      return {
        label: "Changed in another tab",
        detail: `This code was also changed in another tab or on another device ${formatDistanceToNow(state.other.savedAt, { addSuffix: true })}. Both versions are safe. Which one do you want to go on with?`,
        isUrgent: true,
      };
    case "unsaved":
      return {
        label: "Not saved",
        detail:
          "Tutly cannot be reached and this browser has no room left. Download a copy before you close this tab.",
        isUrgent: true,
      };
  }
}

/** Says whether the code is safe, and holds what can be done with it. */
export function DraftStatus({ projectName }: { projectName: string }) {
  const draft = useDraft();
  const { sandpack } = useSandpack();
  const [isAsking, setAsking] = useState(false);
  if (!draft) return null;
  const { state, keeper, starter } = draft;
  const { label, detail, isUrgent } = lookOf(state);

  const choose = (choice: "mine" | "other") => {
    const discarded = keeper.resolve(choice);
    if (!discarded) return;
    const isMine = choice === "mine";
    toast(isMine ? "Going on with this version" : "This is the other version", {
      duration: UNDO_MS,
      action: {
        label: isMine ? "Open the other one" : "Go back to mine",
        onClick: () => keeper.replaceWith(discarded),
      },
    });
  };

  const startOver = () => {
    const before = keeper.current;
    keeper.replaceWith(starter);
    toast("Back to the original files", {
      duration: UNDO_MS,
      action: { label: "Undo", onClick: () => keeper.replaceWith(before) },
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "h-7 gap-1 px-2 text-xs",
              isUrgent
                ? "text-foreground font-medium"
                : "text-muted-foreground font-normal",
            )}
          >
            <span aria-live="polite">{label}</span>
            <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[60] w-72">
          <p className="text-muted-foreground px-2 py-1.5 text-xs">{detail}</p>
          <DropdownMenuSeparator />
          {state.kind === "conflict" && (
            <>
              <DropdownMenuItem onSelect={() => choose("mine")}>
                Keep this one
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => choose("other")}>
                Open the other one
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            onSelect={() =>
              void downloadProjectZip(sandpack.files, projectName)
            }
          >
            Download a copy
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={state.kind === "conflict"}
            onSelect={() => setAsking(true)}
          >
            Start over…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={isAsking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start over?</AlertDialogTitle>
            <AlertDialogDescription>
              This puts the original files back. You can undo it for a minute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my code</AlertDialogCancel>
            <AlertDialogAction onClick={startOver}>
              Start over
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
