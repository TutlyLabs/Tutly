import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";

/** Before something that cannot be taken back with one tap. */
export function Ask({
  title,
  text,
  yes,
  isBusy,
  isDangerous,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  yes: string;
  isBusy: boolean;
  isDangerous?: boolean;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-8">{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={isDangerous ? "destructive" : "default"}
            disabled={isBusy}
            onClick={onYes}
          >
            {yes}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
