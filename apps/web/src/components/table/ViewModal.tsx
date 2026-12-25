"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";

import type { Column } from "./types";

export default function ViewModal({
  open,
  title,
  row,
  columns,
  onClose,
}: {
  open: boolean;
  title: string;
  row: Record<string, any>;
  columns: Column[];
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <dl className="divide-y">
          {columns
            .filter((column) => !column.hidden)
            .map((column) => {
              const label = column.label ?? column.name;
              const value = row[column.key];
              return (
                <div
                  key={column.key}
                  className="flex min-h-11 items-center gap-3 py-1.5 text-sm"
                >
                  <dt className="text-muted-foreground w-32 shrink-0">
                    {label}
                  </dt>
                  <dd className="min-w-0 flex-1 truncate">
                    {column.render ? column.render(value, row) : value}
                  </dd>
                  {value !== null && value !== undefined && value !== "" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Copy ${label}`}
                      onClick={() => {
                        void navigator.clipboard.writeText(String(value));
                        toast.success(`${label} copied`);
                      }}
                    >
                      <Copy />
                    </Button>
                  )}
                </div>
              );
            })}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
