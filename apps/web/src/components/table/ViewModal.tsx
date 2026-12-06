import React from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Button } from "@tutly/ui/button";
import { Label } from "@tutly/ui/label";
import { toast } from "sonner";
import { CopyIcon } from "lucide-react";
import type { Column } from "./DisplayTable";

interface ViewModalProps {
  isViewModalOpen: boolean;
  handleDialogClose: () => void;
  selectedRow: Record<string, any> | null;
  columns: Column[];
}

const ViewModal = ({
  isViewModalOpen,
  handleDialogClose,
  selectedRow,
  columns,
}: ViewModalProps) => (
  <Dialog open={isViewModalOpen} onOpenChange={handleDialogClose}>
    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>View record</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        {columns
          .filter((col) => !col.hidden)
          .map((col) => (
            <div key={col.key} className="group relative">
              <div className="space-y-2">
                <Label>{col.label || col.name}</Label>
                <div className="relative">
                  <div className="bg-muted min-h-9 rounded-md border py-2 pr-10 pl-3 text-sm break-words">
                    {selectedRow?.[col.key]}
                  </div>
                  <Button
                    className="absolute top-1/2 right-1 size-7 -translate-y-1/2 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100"
                    variant="ghost"
                    size="icon"
                    aria-label={`Copy ${col.label || col.name}`}
                    onClick={async () => {
                      await navigator.clipboard.writeText(
                        selectedRow?.[col.key],
                      );
                      toast.success(
                        `${col.label || col.name} copied successfully`,
                      );
                    }}
                  >
                    <CopyIcon className="text-muted-foreground" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={handleDialogClose}>
          Close
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

export default ViewModal;
