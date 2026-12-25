"use client";

import { Ellipsis, Eye, Pencil, Trash2 } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";

import type { IAction } from "./types";

export function RowMenu({
  row,
  label,
  actions,
  onAction,
  onView,
  onEdit,
  onDelete,
}: {
  row: Record<string, any>;
  label: string;
  actions: IAction[];
  onAction: (action: IAction, row: Record<string, any>) => void;
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  if (actions.length === 0 && !onView && !onEdit && !onDelete) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label}>
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44 rounded-xl p-1.5">
        {onView && (
          <DropdownMenuItem onSelect={onView}>
            <Eye />
            View
          </DropdownMenuItem>
        )}
        {onEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil />
            Edit
          </DropdownMenuItem>
        )}
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.label}
            variant={action.variant}
            onSelect={() => onAction(action, row)}
          >
            {action.icon}
            {action.label}
          </DropdownMenuItem>
        ))}
        {onDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
