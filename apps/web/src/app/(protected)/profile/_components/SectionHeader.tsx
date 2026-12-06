"use client";

import { MoreVertical, Pencil, X } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";

interface SectionHeaderProps {
  title: string;
  description?: string;
  isEditing: boolean;
  onToggle: () => void;
  extraActions?: React.ReactNode;
}

export function SectionHeader({
  title,
  description,
  isEditing,
  onToggle,
  extraActions,
}: SectionHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-foreground text-base font-semibold">{title}</h2>
        {description && (
          <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={`${title} options`}
          >
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={onToggle} className="cursor-pointer gap-2">
            {isEditing ? (
              <>
                <X className="size-4" />
                Cancel
              </>
            ) : (
              <>
                <Pencil className="size-4" />
                Edit
              </>
            )}
          </DropdownMenuItem>
          {extraActions}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
