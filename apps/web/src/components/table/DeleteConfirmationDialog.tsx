import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Button } from "@tutly/ui/button";
import type { Column } from "./DisplayTable";
import { toast } from "sonner";

interface DeleteConfirmationProps {
  isDeleteModalOpen: boolean;
  handleDialogClose: () => void;
  selectedRow: Record<string, any> | null;
  columns: Column[];
  onDelete: (row: Record<string, any>) => Promise<void>;
}

export const DeleteConfirmation = ({
  isDeleteModalOpen,
  handleDialogClose,
  selectedRow,
  columns,
  onDelete,
}: DeleteConfirmationProps) => (
  <Dialog open={isDeleteModalOpen} onOpenChange={handleDialogClose}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Delete record</DialogTitle>
        <DialogDescription>
          Are you sure you want to delete this record? This cannot be undone.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="bg-muted space-y-1.5 rounded-lg border p-3 text-sm break-words">
          <div className="text-muted-foreground font-mono text-xs">
            ID {selectedRow?.id}
          </div>
          {columns
            .filter((col) => !col.hidden)
            .slice(0, 3)
            .map((col) => (
              <div key={col.key} className="text-sm">
                <span className="text-muted-foreground">
                  {col.label || col.name}:
                </span>{" "}
                {col.type === "date"
                  ? new Date(selectedRow?.[col.key]).toLocaleDateString()
                  : col.render
                    ? col.render(selectedRow?.[col.key], selectedRow)
                    : selectedRow?.[col.key]}
              </div>
            ))}
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={handleDialogClose}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={async () => {
            if (selectedRow) {
              try {
                await onDelete(selectedRow);
                handleDialogClose();
              } catch (error) {
                toast.error("Failed to delete record");
              }
            }
          }}
        >
          Delete
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
